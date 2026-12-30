/* ============================================================
   Файлы Office с макросами (.xlam, .xlsm, .docm…): разложить на
   файлы проекта и собрать обратно. Только данные — без DOM.

   Проект:  Макросы/{Модули,Классы,Формы,Книга}  — код VBA
            Лента/        — customUI: лента и её картинки
            Пакет/        — остальные части файла как есть
            Исходник/     — файл, из которого разложено
            addin.json    — имя файла и порядок частей
   ============================================================ */
const OFFICE_EXT = new Set(['xlam', 'xlsm', 'xlsb', 'xltm', 'xlsx', 'docm', 'dotm', 'docx', 'pptm', 'ppam', 'potm', 'pptx']);
const OFFICE_MANIFEST = 'addin.json';
const OFFICE_DIRS = { bas: 'Макросы/Модули', cls: 'Макросы/Классы', frm: 'Макросы/Формы', doc: 'Макросы/Книга' };
const OFFICE_CODE = 'Макросы/', OFFICE_UI = 'Лента/', OFFICE_PKG = 'Пакет/', OFFICE_SRC = 'Исходник/', OFFICE_BACKUP = 'Исходник/Резерв/';
const OFFICE_IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', ico: 'image/x-icon', emf: 'image/x-emf', wmf: 'image/x-wmf', tif: 'image/tiff', tiff: 'image/tiff' };
const OFFICE_JUNK = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|\.gitkeep|\._[^/]*|~\$[^/]*)$/i; // служебное от Windows и macOS — в файл не идёт
const REL_UI14 = 'http://schemas.microsoft.com/office/2007/relationships/ui/extensibility';
const REL_UI = 'http://schemas.microsoft.com/office/2006/relationships/ui/extensibility';
const REL_IMAGE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';

const isOfficeName = name => OFFICE_EXT.has(extOf(name));
/** Часть архива → путь в проекте и обратно */
const officeToProject = p => /^customUI\//i.test(p) ? OFFICE_UI + p.slice(9) : OFFICE_PKG + p;
const officeFromProject = p => p.startsWith(OFFICE_UI) ? 'customUI/' + p.slice(OFFICE_UI.length) : p.startsWith(OFFICE_PKG) ? p.slice(OFFICE_PKG.length) : null;

function officeModuleBytes(text, cp) {
  const enc = cp === 1251 ? 'windows-1251' : /^[\x00-\x7F]*$/.test(text) ? 'windows-1251' : 'utf-8';
  return encodeText(text, enc).bytes;
}

/** Байты файла Office → { files: [{ path, data }], info } */
async function officeSplit(bytes, fileName) {
  if (OLE.isOle(bytes)) {
    const root = OLE.read(bytes);
    if (OLE.find(root, 'EncryptedPackage')) throw new Error('файл зашифрован паролем на открытие. Снимите пароль в Excel (Файл → Сведения → Защита) и откройте снова');
    throw new Error('это старый формат (.xla/.xls). Сохраните файл в Excel как .xlam или .xlsm и откройте снова');
  }
  const all = (await ZIP.unpack(bytes)).filter(e => !e.dir);
  if (!all.some(e => e.path === '[Content_Types].xml')) throw new Error('внутри нет [Content_Types].xml — это не файл Office');
  const files = [], vbaPart = all.find(e => /(^|\/)vbaProject\.bin$/i.test(e.path));
  let vba = null, vbaError = '';
  if (vbaPart) { try { vba = vbaProjectRead(vbaPart.data); } catch (e) { vbaError = e.message; } }
  for (const m of vba ? vba.modules : []) files.push({ path: `${OFFICE_DIRS[m.kind]}/${m.name}.${m.kind === 'doc' ? 'cls' : m.kind}`, data: officeModuleBytes(vbaModuleFile(m), vba.codepage) });
  for (const e of all) files.push({ path: officeToProject(e.path), data: e.data });
  const manifest = { format: 1, file: fileName, vba: vbaPart && vba ? vbaPart.path : null, parts: all.map(e => e.path) };
  files.push({ path: OFFICE_MANIFEST, data: new TextEncoder().encode(JSON.stringify(manifest, null, 2) + '\n') });
  files.push({ path: OFFICE_SRC + fileName, data: bytes });
  const n = k => vba ? vba.modules.filter(m => m.kind === k).length : 0;
  return {
    files, info: {
      modules: n('bas'), classes: n('cls'), forms: n('frm'), docs: n('doc'), hasVba: !!vba, vbaError,
      ribbons: all.filter(e => /^customUI\/[^/]+\.xml$/i.test(e.path)).length, parts: all.length,
      locked: !!vba && vba.locked, signed: all.some(e => /vbaProjectSignature/i.test(e.path)), references: vba ? vba.references : [], codepage: vba ? vba.codepage : 0,
    },
  };
}
function officeManifest(text) {
  let m; try { m = JSON.parse(text); } catch { throw new Error(`${OFFICE_MANIFEST} повреждён: это не JSON`); }
  if (!m || m.format !== 1 || typeof m.file !== 'string') throw new Error(`${OFFICE_MANIFEST} — не описание надстройки CodePad`);
  return Object.assign({ parts: [], vba: null }, m, { file: baseName(m.file.replace(/\\/g, '/')) });
}

/** files: Map путь → Uint8Array (всё содержимое проекта надстройки).
    → { bytes, name, changed: { modules, added, removed, parts }, warnings } */
async function officeBuild(files) {
  const text = p => bytesToText(files.get(p), p);
  if (!files.has(OFFICE_MANIFEST)) throw new Error(`в проекте нет ${OFFICE_MANIFEST} — он появляется, когда надстройку раскладывает CodePad`);
  const man = officeManifest(text(OFFICE_MANIFEST)), warnings = [];
  const parts = new Map();
  for (const [p, d] of files) { const z = officeFromProject(p); if (z && !OFFICE_JUNK.test(p)) parts.set(z, d); }
  if (!parts.has('[Content_Types].xml')) throw new Error(`нет файла ${OFFICE_PKG}[Content_Types].xml — без него Excel не откроет надстройку`);
  const changed = { modules: [], added: [], removed: [], parts: [] };

  if (man.vba) {
    const base = parts.get(man.vba);
    if (!base) throw new Error(`нет файла ${OFFICE_PKG}${man.vba} — в нём хранятся формы, ссылки и свойства проекта VBA`);
    const docs = new Set(vbaProjectRead(base).modules.filter(m => m.kind === 'doc').map(m => m.name.toLowerCase())), mods = [];
    for (const [p] of files) {
      if (!p.startsWith(OFFICE_CODE) || !/\.(bas|cls|frm)$/i.test(p)) continue;
      const t = text(p), nm = (/^Attribute\s+VB_Name\s*=\s*"([^"]*)"/im.exec(t) || [])[1] || stemOf(baseName(p));
      const ext = extOf(p), kind = ext !== 'cls' ? ext : p.startsWith(OFFICE_DIRS.doc + '/') || docs.has(nm.toLowerCase()) ? 'doc' : 'cls';
      mods.push({ path: p, kind, text: t });
    }
    const r = vbaProjectWrite(base, mods);
    Object.assign(changed, { modules: r.changed, added: r.added, removed: r.removed });
    if (r.kept.length) warnings.push(`Нет файлов модулей: ${r.kept.join(', ')}. Они живут вместе с листами, поэтому остались в надстройке с прежним кодом.`);
    parts.set(man.vba, r.bytes);
    if (r.bytes !== base && [...parts.keys()].some(k => /vbaProjectSignature/i.test(k))) {
      officeDropSignature(parts, man.vba);
      warnings.push('Цифровая подпись макросов снята: после правок кода она недействительна. Подпишите надстройку заново в редакторе VBA.');
    }
  } else if ([...files.keys()].some(p => p.startsWith(OFFICE_CODE))) warnings.push('В файле нет проекта VBA, поэтому модули из папки «Макросы» не вошли. Добавьте в Excel любой макрос и обновите проект из файла.');
  officeFixRibbon(parts);

  // что изменилось относительно исходника; заодно проверяем правленый XML
  let src = null;
  const srcBytes = files.get(OFFICE_SRC + man.file);
  if (srcBytes) try { src = new Map((await ZIP.unpack(srcBytes)).filter(e => !e.dir).map(e => [e.path, e.data])); } catch { /* исходник испорчен — проверим весь XML */ }
  officeCheckTypes(parts, src);
  for (const [p, d] of parts) {
    const same = src && src.has(p) && bytesEqual(src.get(p), d);
    if (same) continue;
    if (src && p !== man.vba) changed.parts.push(p);
    if (!/\.(xml|rels|vml)$/i.test(p)) continue;
    const { error } = xmlParse(bytesToText(d, p));
    if (error && !/\.vml$/i.test(p)) throw Object.assign(new Error(`«${officeToProject(p)}», строка ${error.line}: ${error.message}`), { path: officeToProject(p), line: error.line });
  }
  if (src) for (const p of src.keys()) if (!parts.has(p) && !/vbaProjectSignature|vbaProject\.bin\.rels/i.test(p)) changed.parts.push(p + ' (удалено)');
  if (changed.parts.length && [...parts.keys()].some(p => p.startsWith('_xmlsignatures/'))) warnings.push('Файл подписан целиком — после правок подпись документа станет недействительной.');

  const order = new Map(man.parts.map((p, i) => [p, i])), rank = p => p === '[Content_Types].xml' ? -1 : order.has(p) ? order.get(p) : 1e9;
  const list = [...parts].map(([path, data]) => ({ path, data })).sort((a, b) => rank(a.path) - rank(b.path));
  return { bytes: new Uint8Array(await (await ZIP.pack(list)).arrayBuffer()), name: man.file, changed, warnings };
}
function bytesEqual(a, b) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }

const officeText = (parts, p) => parts.has(p) ? bytesToText(parts.get(p), p) : '';
const officeSet = (parts, p, t) => parts.set(p, new TextEncoder().encode(t));
/** Вырезать из XML пустые элементы, для которых test(элемент) истинно */
function officeCut(xml, test) {
  const { root, error } = xmlParse(xml); if (error) return xml;
  return root.children.filter(test).reverse().reduce((s, n) => s.slice(0, n.at) + s.slice(n.end), xml);
}
function officeAdd(xml, item) { return /<\/\w[\w:]*>\s*$/.test(xml) ? xml.replace(/<\/\w[\w:]*>\s*$/, m => item + m) : xml.replace(/\/>\s*$/, m => '>' + item + '</Relationships>'); }

function officeDropSignature(parts, vbaPath) {
  const rels = vbaPath.replace(/([^/]+)$/, '_rels/$1.rels'), sig = [...parts.keys()].filter(k => /vbaProjectSignature/i.test(k));
  for (const p of sig) parts.delete(p);
  if (parts.has(rels)) {
    const t = officeCut(officeText(parts, rels), n => /vbaProjectSignature/i.test(n.attrs.Target || ''));
    if (/<Relationship\s/.test(t)) officeSet(parts, rels, t); else parts.delete(rels);
  }
  officeSet(parts, '[Content_Types].xml', officeCut(officeText(parts, '[Content_Types].xml'), n => /vbaProjectSignature/i.test(n.attrs.PartName || '')));
}

/** Связи ленты: новый customUI*.xml и картинки из Лента/images подключаются сами, удалённые — отключаются */
function officeFixRibbon(parts) {
  const RELS = '_rels/.rels', empty = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  const norm = (dir, t) => { const s = t.startsWith('/') ? [] : dir.split('/').filter(Boolean); for (const x of t.split('/')) if (x === '..') s.pop(); else if (x && x !== '.') s.push(x); return s.join('/'); };
  const low = new Map([...parts.keys()].map(k => [k.toLowerCase(), k]));
  const freeId = (xml, want) => { let id = want, i = 1; while (new RegExp(`\\bId="${id}"`).test(xml)) id = want + ++i; return id; };
  if (!parts.has(RELS)) return;
  const was = officeText(parts, RELS), isUi = n => n.attrs.Type === REL_UI || n.attrs.Type === REL_UI14;
  let rels = officeCut(was, n => isUi(n) && !low.has(norm('', n.attrs.Target || '').toLowerCase()));
  const linked = new Set((xmlParse(rels).root || { children: [] }).children.filter(isUi).map(n => norm('', n.attrs.Target || '').toLowerCase()));
  const kinds = new Set((xmlParse(rels).root || { children: [] }).children.filter(isUi).map(n => n.attrs.Type));
  const uis = [...parts.keys()].filter(p => /^customUI\/[^/]+\.xml$/i.test(p));
  for (const p of uis) {
    const type = /schemas\.microsoft\.com\/office\/2009\/07\/customui/i.test(officeText(parts, p)) ? REL_UI14 : REL_UI;
    if (linked.has(p.toLowerCase()) || kinds.has(type)) continue; // на каждую версию схемы — одна лента
    kinds.add(type); rels = officeAdd(rels, `<Relationship Id="${freeId(rels, type === REL_UI14 ? 'rUI14' : 'rUI')}" Type="${type}" Target="${xmlEscape(p)}"/>`);
  }
  if (rels !== was) officeSet(parts, RELS, rels);
  const imgs = [...parts.keys()].filter(p => /^customUI\//i.test(p) && OFFICE_IMG[extOf(p)]);
  let types = officeText(parts, '[Content_Types].xml'); const t0 = types;
  for (const p of imgs) if (!new RegExp(`<Default[^>]*Extension="${extOf(p)}"`, 'i').test(types)) types = types.replace(/(<Types[^>]*>)/, `$1<Default Extension="${extOf(p)}" ContentType="${OFFICE_IMG[extOf(p)]}"/>`);
  if (types !== t0) officeSet(parts, '[Content_Types].xml', types);
  for (const ui of uis) {
    const rp = `customUI/_rels/${baseName(ui)}.rels`, a = parts.has(rp) ? officeText(parts, rp) : empty;
    let b = officeCut(a, n => n.attrs.Type === REL_IMAGE && n.attrs.TargetMode !== 'External' && !low.has(norm('customUI', n.attrs.Target || '').toLowerCase()));
    const root = xmlParse(b).root, have = new Set(root ? root.children.map(n => norm('customUI', n.attrs.Target || '').toLowerCase()) : []);
    const used = officeText(parts, ui), ids = new Map(root ? root.children.map(n => [n.attrs.Id, n.attrs.Target || '']) : []);
    for (const p of imgs) {
      const id = stemOf(baseName(p));
      if (have.has(p.toLowerCase()) || !new RegExp(`\\bimage\\s*=\\s*["']${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`).test(used)) continue;
      const fail = msg => { throw Object.assign(new Error(`«${officeToProject(p)}»: ${msg}`), { path: officeToProject(ui) }); };
      if (ids.has(id)) fail(`имя «${id}» уже занято (${ids.get(id)}). Переименуйте картинку и укажите новое имя в image="…"`);
      if (!/^[A-Za-z_\u0400-\u04FF][\w.\-\u0400-\u04FF]*$/.test(id)) fail('имя картинки ленты должно начинаться с буквы и быть без пробелов');
      ids.set(id, p);
      b = officeAdd(b, `<Relationship Id="${xmlEscape(id)}" Type="${REL_IMAGE}" Target="${xmlEscape(p.slice(9))}"/>`);
    }
    if (b !== a) officeSet(parts, rp, b);
  }
}
/** У каждой части пакета должен быть тип содержимого, иначе Excel предложит «восстановить» файл */
function officeCheckTypes(parts, known) {
  let xml = officeText(parts, '[Content_Types].xml'); const { root } = xmlParse(xml); if (!root) return;
  const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
  const low = new Set([...parts.keys()].map(p => p.toLowerCase())), part = n => dec(n.attrs.PartName || '').replace(/^\//, '').toLowerCase();
  const cut = officeCut(xml, n => n.local === 'Override' && !low.has(part(n)));
  if (cut !== xml) officeSet(parts, '[Content_Types].xml', cut);
  const exts = new Set(), names = new Set();
  for (const n of root.children) if (n.local === 'Default') exts.add((n.attrs.Extension || '').toLowerCase()); else names.add(part(n));
  for (const p of parts.keys()) {
    if (p === '[Content_Types].xml' || exts.has(extOf(p)) || names.has(dec(p).toLowerCase()) || (known && known.has(p))) continue;
    const path = officeToProject(p);
    throw Object.assign(new Error(path.startsWith(OFFICE_UI) ? `«${path}»: такой файл в ленту не подключить — подходят картинки PNG, JPG, GIF, BMP, ICO` : `«${path}»: у этой части нет типа в ${OFFICE_PKG}[Content_Types].xml. Опишите её там или уберите файл из папки`), { path });
  }
}

/* ---------- Обновление из файла ---------- */
/** Части, которые ведёт сборка и сам Excel, а не человек: при обновлении они берутся из файла */
const officeIsService = p => p === OFFICE_MANIFEST || /(^|\/)vbaProject\.bin$|\.rels$|vbaProjectSignature/i.test(p) || p === OFFICE_PKG + '[Content_Types].xml';
const officeIsCode = p => p.startsWith(OFFICE_CODE) && /\.(bas|cls|frm)$/i.test(p);
const officeModuleName = (d, p) => (/^Attribute\s+VB_Name\s*=\s*"([^"]*)"/im.exec(bytesToText(d, p)) || [])[1] || stemOf(baseName(p));
/** Map путь → байты в Map ключ → { path, data }: модули сопоставляем по имени, файл могли перенести в другую папку */
function officeIndex(files) {
  const out = new Map();
  for (const [path, data] of files) {
    if (path.startsWith(OFFICE_SRC)) continue;
    const k = officeIsCode(path) ? 'модуль:' + officeModuleName(data, path).toLowerCase() : path;
    out.set(out.has(k) ? path : k, { path, data });
  }
  return out;
}
/** Трёхсторонняя сверка: base — общий предок, mine — проект, theirs — новый файл (Map путь → байты).
    → { take: записать из файла, drop: удалить, conflicts: менялось и там и тут } — пути в проекте;
      data: Map путь → байты из файла; old: Map путь → прежний путь, если у модуля сменился тип */
function officeMerge(base, mine, theirs) {
  const take = [], drop = [], conflicts = [], data = new Map(), old = new Map(), B = officeIndex(base), M = officeIndex(mine), T = officeIndex(theirs);
  const eq = (a, b) => (!a && !b) || (!!a && !!b && extOf(a.path) === extOf(b.path) && (bytesEqual(a.data, b.data) || (/\.(bas|cls|frm)$/i.test(a.path) && ovSame(bytesToText(a.data, a.path), bytesToText(b.data, b.path)))));
  for (const k of new Set([...B.keys(), ...M.keys(), ...T.keys()])) {
    const b = B.get(k), m = M.get(k), t = T.get(k);
    if (eq(m, t) || eq(b, t)) continue;
    const path = m && (!t || extOf(m.path) === extOf(t.path)) ? m.path : t ? t.path : b.path;
    if (t) { data.set(path, t.data); if (m && m.path !== path) old.set(path, m.path); }
    if (officeIsService(path) || eq(b, m)) (t ? take : drop).push(path); else conflicts.push(path);
  }
  return { take, drop, conflicts, data, old };
}
/** Насколько версии различаются: сколько строк модулей и ленты не совпало (и по единице за прочие части) */
function officeDistance(a, b) {
  const A = officeIndex(a), B = officeIndex(b); let n = 0;
  for (const k of new Set([...A.keys(), ...B.keys()])) {
    const x = A.get(k), y = B.get(k), p = (x || y).path;
    if (officeIsService(p) || (x && y && bytesEqual(x.data, y.data))) continue;
    if (!officeIsCode(p) && !p.startsWith(OFFICE_UI)) { n++; continue; }
    const cnt = new Map(), lines = (e, d) => { for (const l of e ? bytesToText(e.data, e.path).split(/\r\n|\r|\n/) : []) cnt.set(l, (cnt.get(l) || 0) + d); };
    lines(x, 1); lines(y, -1);
    for (const v of cnt.values()) n += Math.abs(v);
  }
  return n;
}
/** Общий предок: какая из известных версий ближе к новому файлу. versions — от старых к новым;
    при равенстве берём более старую: лишний спор лучше потерянной правки */
function officePickBase(versions, theirs) {
  let best = null, min = Infinity;
  for (const v of versions) { const d = officeDistance(v, theirs); if (d < min) { min = d; best = v; } }
  return best || new Map();
}

/** Заготовка ленты: вкладка с одной кнопкой */
function officeRibbonTemplate(tab, callback) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<customUI xmlns="http://schemas.microsoft.com/office/2009/07/customui">
  <ribbon>
    <tabs>
      <tab id="tabMain" label="${xmlEscape(tab)}">
        <group id="grpMain" label="Действия">
          <button id="btnRun" label="Запустить" size="large" imageMso="HappyFace" onAction="${xmlEscape(callback)}" screentip="Запустить макрос"/>
        </group>
      </tab>
    </tabs>
  </ribbon>
</customUI>
`;
}
