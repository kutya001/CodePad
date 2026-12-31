/* ============================================================
   История версий файлов и недавние файлы.
   При каждом сохранении прежний и новый текст остаются в браузере
   (IndexedDB, «hist:<файл>»): можно сравнить и вернуть.
   ============================================================ */
const HIST_MAX = 40;                       // версий на файл
const HIST_BYTES = 4 * 1024 * 1024;        // знаков на файл
const HIST_ONE = 1024 * 1024;              // файлы больше не запоминаем
const HIST_FILES = 300;                    // файлов всего
let histQueue = Promise.resolve();

/** Какие версии оставить: свежие все, старше суток — по одной за 10 минут, не больше предела */
function histThin(items, now = Date.now()) {
  const out = []; let size = 0, last = 0;
  for (const x of items.slice().sort((a, b) => b.at - a.at)) {
    if (out.length >= HIST_MAX || size + x.text.length > HIST_BYTES && out.length) break;
    if (now - x.at > 864e5 && last && last - x.at < 6e5) continue;
    out.push(x); size += x.text.length; last = x.at;
  }
  return out;
}
async function histKey(tab) {
  if (tab.projectId && tab.path) return 'hist:p:' + tab.projectId + ':' + tab.path;
  if (!tab.handle || tab.handle.isVirtual) return null;
  if (!tab.fileId) await recentTouch(tab);
  return tab.fileId ? 'hist:f:' + tab.fileId : null;
}
/** Вызывается из markSaved: prev — что было в файле до этого */
function histAdd(tab, prev, text) {
  if (!settings.history || prev === text || text.length > HIST_ONE || tab.tour) return;
  histQueue = histQueue.then(async () => {
    const key = await histKey(tab); if (!key) return;
    const rec = (await IDB.get(key)) || { name: tab.name, items: [] }, now = Date.now();
    if (!rec.items.length && prev) rec.items.push({ at: now - 1, text: prev, first: true });
    if (rec.items.length && rec.items[0].text === text) return;
    rec.name = tab.name; rec.items = histThin([{ at: now, text }, ...rec.items], now);
    await IDB.set(key, rec);
    const idx = [key, ...((await IDB.get('histIndex')) || []).filter(k => k !== key)];
    for (const k of idx.splice(HIST_FILES)) await IDB.del(k);
    await IDB.set('histIndex', idx);
  }).catch(e => console.warn('История версий', e));
}
/** Файл или папку проекта переименовали — история остаётся при нём */
function histMove(projectId, from, to) {
  histQueue = histQueue.then(async () => {
    const pre = 'hist:p:' + projectId + ':', idx = (await IDB.get('histIndex')) || []; let any = false;
    for (let i = 0; i < idx.length; i++) {
      const k = idx[i], p = k.startsWith(pre) ? k.slice(pre.length) : null;
      if (p == null || p !== from && !p.startsWith(from + '/')) continue;
      const nk = pre + to + p.slice(from.length), rec = await IDB.get(k);
      if (rec) await IDB.set(nk, rec);
      await IDB.del(k); idx[i] = nk; any = true;
    }
    if (any) await IDB.set('histIndex', [...new Set(idx)]);
  }).catch(e => console.warn('История версий', e));
}
async function histClear() { await histQueue; await IDB.delPrefix('hist:'); await IDB.del('histIndex'); }
async function histDialog() {
  const t = state.active; await histQueue;
  const key = t && await histKey(t), rec = key && await IDB.get(key), cur = t.model.getValue(), items = rec ? rec.items : [];
  if (!items.length) { toast(t.untitled ? 'История появится после первого сохранения файла' : settings.history ? 'Версий пока нет: они появляются при сохранении' : 'История версий выключена в настройках', 'info', 3500); return; }
  let closeFn; const list = el('div', { class: 'hist-list' }), n = s => s.split(/\r\n|\r|\n/).length;
  items.forEach((x, i) => {
    const same = normEol(x.text) === normEol(cur), when = new Date(x.at), d = items[i + 1] ? n(x.text) - n(items[i + 1].text) : 0;
    list.append(el('div', { class: 'hist-row' + (same ? ' same' : '') },
      el('div', { class: 'hist-when' }, el('b', { text: when.toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }) }), el('span', { text: when.toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }) })),
      el('span', { class: 'hist-info', text: x.first ? 'до первой правки' : `${n(x.text)} ${plural(n(x.text), 'строка', 'строки', 'строк')}${d ? ` (${d > 0 ? '+' : '−'}${Math.abs(d)})` : ''}` }),
      same ? el('span', { class: 'hist-now', text: 'сейчас в редакторе' }) : el('div', { class: 'hist-act' },
        el('button', { class: 'btn btn-sm', type: 'button', text: 'Сравнить', onclick: () => { closeFn(); activateTab(t); openDiff({ kind: 'text', text: x.text, tab: t, title: `${t.name} — ${when.toLocaleString('ru')}` }, { kind: 'tab', tab: t, title: t.name + ' — сейчас' }); } }),
        el('button', { class: 'btn btn-sm', type: 'button', text: 'Вернуть', onclick: () => { closeFn(); histRestore(t, x.text, when); } }))));
  });
  openModal({ title: 'История версий — ' + t.name, width: 620, body: el('div', null, el('div', { class: 'field-hint', text: 'Версии запоминаются при сохранении и хранятся только в этом браузере.' }), list), autofocus: false, onOpen: ({ close }) => { closeFn = () => close(null); }, buttons: [{ label: 'Закрыть', primary: true, value: null }] });
}
function histRestore(t, text, when) {
  if (!state.tabs.includes(t)) return;
  const m = t.model; m.pushStackElement(); m.pushEditOperations([], [{ range: m.getFullModelRange(), text }], () => null); m.pushStackElement(); activateTab(t);
  toast(`Возвращена версия от ${when.toLocaleString('ru')}. Отменить — ${kbd('Ctrl+Z')}, оставить — сохраните файл`, 'ok', 4500);
}
cmd('fileHistory', 'История версий файла…', () => histDialog(), { needsTab: true });

/* ---------- Недавние файлы ---------- */
let recentFiles = [], recentReady = null;
const recentLoad = () => recentReady || (recentReady = IDB.get('recentFiles').then(l => { recentFiles = l || []; }).catch(() => { recentReady = null; }));
/** Отметить открытый файл с диска; у вкладки появляется постоянный номер файла */
async function recentTouch(tab) {
  if (!settings || !tab.handle || tab.handle.isVirtual || tab.projectId || !tab.handle.isSameEntry) return;
  await recentLoad(); let hit = null;
  for (const r of recentFiles) if (r.name === tab.handle.name && await r.handle.isSameEntry(tab.handle).catch(() => false)) { hit = r; break; }
  hit = hit || { id: tab.fileId || uid(), handle: tab.handle, name: tab.handle.name };
  hit.at = Date.now(); tab.fileId = hit.id;
  recentFiles = [hit, ...recentFiles.filter(r => r !== hit)].slice(0, 30);
  await IDB.set('recentFiles', recentFiles);
}
function recentMenu() {
  if (!recentFiles.length) return [{ label: 'Список пуст', disabled: true, run: () => {} }];
  return [...recentFiles.slice(0, 15).map((r, i) => ({ label: r.name, badge: badgeFor(r.name), badgeColor: colorVarFor(r.name), key: i ? '' : fmtDate(r.at), run: () => recentOpen(r) })), SEP,
    { label: 'Очистить список', icon: 'x', run: async () => { recentFiles = []; await IDB.set('recentFiles', []); } }];
}
async function recentOpen(r) {
  if (!(await ensurePermission(r.handle, 'readwrite').catch(() => false))) { toast('Нет доступа к файлу', 'warn'); return; }
  try { await r.handle.getFile(); } catch { toast(`«${r.name}» не найден: его удалили или перенесли`, 'warn', 3500); recentFiles = recentFiles.filter(x => x !== r); await IDB.set('recentFiles', recentFiles); return; }
  await openFileHandle(r.handle);
}
