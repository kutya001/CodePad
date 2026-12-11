/* ============================================================
   Проекты: создание по шаблону, «Мои проекты в браузере»,
   импорт ZIP и папки, скачивание, сохранение на диск
   ============================================================ */
function projectNameFree(name, existing) {
  const used = new Set(existing.map(p => p.name.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) if (!used.has((name + ' ' + i).toLowerCase())) return name + ' ' + i;
}

async function newProjectDialog(preTemplate = 'web', { name = null, memory = null, after = null } = {}) {
  const existing = await VFS.list();
  let tplId = preTemplate, where = 'browser';
  const nameInp = el('input', { class: 'cp-input', type: 'text', spellcheck: 'false', autocomplete: 'off' });
  nameInp.value = projectNameFree(name || 'Мой проект', existing);
  const err = el('div', { class: 'field-err' });
  const grid = el('div', { class: 'tpl-grid' });
  const renderTpl = () => {
    grid.innerHTML = '';
    for (const t of PROJECT_TEMPLATES) {
      const b = el('button', { class: 'tpl' + (t.id === tplId ? ' on' : ''), type: 'button', style: { '--bc': `var(${t.color})` } },
        el('div', { class: 'tpl-top' }, el('span', { class: 'wl-ic', style: { '--bc': `var(${t.color})`, width: '28px', height: '28px' }, html: icon(t.icon) }), el('span', { text: t.name })),
        el('div', { class: 'tpl-desc', text: t.desc }));
      b.addEventListener('click', () => { tplId = t.id; renderTpl(); });
      b.addEventListener('dblclick', () => $('.modal .btn-primary') && $('.modal .btn-primary').click());
      grid.append(b);
    }
  };
  renderTpl();
  const loc = (id, title, text, disabled) => {
    const r = el('label', { class: 'loc' + (where === id ? ' on' : ''), style: disabled ? { opacity: .5, pointerEvents: 'none' } : null },
      el('input', { type: 'radio', name: 'loc', value: id, checked: where === id || null, disabled: disabled || null }),
      el('div', null, el('b', { text: title }), el('span', { text: text })));
    r.querySelector('input').addEventListener('change', () => { where = id; $$('.loc', locRow).forEach(x => x.classList.toggle('on', x.querySelector('input').checked)); });
    return r;
  };
  const locRow = el('div', { class: 'loc-row' },
    loc('browser', 'В браузере', 'Хранится здесь, без доступа к диску. Можно скачать ZIP.'),
    loc('disk', 'В папке на компьютере', hasFS ? 'Выберите место — внутри появится папка проекта.' : 'Нужен Chrome или Edge', !hasFS));
  const memCb = el('input', { type: 'checkbox', checked: (memory != null ? memory : LS.get('newProjMemory', true)) || null });
  const body = el('div', null,
    el('label', { class: 'field-label', text: 'Название проекта' }), nameInp, err,
    el('label', { class: 'field-label', text: 'Шаблон' }), grid,
    el('label', { class: 'field-label', text: 'Где хранить' }), locRow,
    el('label', { class: 'check', style: { marginTop: '12px' } }, memCb, el('span', { text: 'Память проекта для ИИ — папка AI/ (инструкция, буфер, решения, глоссарий, план)' })));
  const res = await openModal({
    title: 'Новый проект', width: 640, body, autofocus: false,
    onOpen: () => setTimeout(() => { nameInp.focus(); nameInp.select(); }, 40),
    buttons: [{ label: 'Отмена', value: null }, {
      label: 'Создать', primary: true, onClick: () => {
        const v = nameInp.value.trim();
        const m = validateName(v);
        if (m) { err.textContent = m; nameInp.focus(); return false; }
        LS.set('newProjMemory', memCb.checked);
        return { name: v, tplId, where, memory: memCb.checked };
      }
    }]
  });
  if (!res) return;
  const pid = state.project && state.project.id;
  await createProject(res.name, PROJECT_TEMPLATES.find(t => t.id === res.tplId), res.where, { memory: res.memory });
  if (after && state.project && state.project.id !== pid) await after();
}

async function createProject(name, tpl, where = 'browser', { memory = false } = {}) {
  const files = templateBytes(tpl, name);
  if (memory) for (const [p, t] of Object.entries(memTemplates(name))) if (!files[p]) files[p] = encodeText(t, 'utf-8').bytes;
  try {
    let handle;
    if (where === 'disk') {
      const parent = await window.showDirectoryPicker({ id: 'codepad-new', mode: 'readwrite' }).catch(e => { if (e.name === 'AbortError') return null; throw e; });
      if (!parent) return;
      if (await entryExists(parent, name)) {
        const dir = await parent.getDirectoryHandle(name);
        let any = false; for await (const _ of dir.keys()) { any = true; break; }
        if (any && !(await confirmDialog('Папка уже есть', `В выбранном месте уже есть непустая папка «${name}». Добавить файлы шаблона в неё?`, { okLabel: 'Добавить' }))) return;
      }
      handle = await parent.getDirectoryHandle(name, { create: true });
      for (const [p, b] of Object.entries(files)) await writeFileAt(handle, p, b);
      for (const d of tpl.dirs || []) { let h = handle; for (const s of d.split('/')) h = await h.getDirectoryHandle(s, { create: true }); }
    } else {
      const id = await VFS.create(name, files, { template: tpl.id, dirs: tpl.dirs || [] });
      handle = await VFS.open(id);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    }
    await openProject(handle, { restore: false });
    if (tpl.open) {
      await expandPath(tpl.open, false); renderTree();
      const t = await openFileByPath(tpl.open);
      if (t && t.type === 'html') { t.viewMode = 'split'; applyViewLayout(); renderToolbarState(); }
    }
  } catch (e) { toast('Не удалось создать проект: ' + e.message, 'error', 5000); }
}

/* ---------- Мои проекты в браузере ---------- */
async function projectsDialog() {
  let closeFn = null;
  const list = el('div', { class: 'pm-list' });
  const render = async () => {
    const items = await VFS.list();
    list.innerHTML = '';
    if (!items.length) list.append(el('div', { class: 'rp-empty big', text: 'Проектов в браузере пока нет. Создайте новый или импортируйте ZIP-архив.' }));
    for (const p of items) {
      const isCur = state.project && state.project.handle.isVirtual && state.project.handle.projectId === p.id;
      const act = (ic, title, fn, danger) => el('button', { class: 'icon-btn', type: 'button', title, html: icon(ic), style: danger ? { color: 'var(--err)' } : null, onclick: e => { e.stopPropagation(); fn(); } });
      const row = el('div', { class: 'pm-row' + (isCur ? ' current' : '') },
        el('span', { class: 'wl-ic', style: { '--bc': 'var(--c-ai)', width: '34px', height: '34px' }, html: icon('app-window') }),
        el('div', { class: 'pm-main', title: 'Открыть', onclick: async () => { closeFn && closeFn(); const h = await VFS.open(p.id); if (h) openProject(h); } },
          el('div', { class: 'pm-name', text: p.name + (isCur ? ' — открыт' : '') }),
          el('div', { class: 'pm-meta', text: `${p.files || 0} ${plural(p.files || 0, 'файл', 'файла', 'файлов')} · ${fmtSize(p.size || 0)} · изменён ${fmtDate(p.updated)}` })),
        el('div', { class: 'pm-actions' },
          act('download', 'Скачать ZIP', async () => { const h = await VFS.open(p.id); downloadZip(h, p.name); }),
          act('hard-drive', 'Сохранить копию в папку на компьютере', () => exportProjectToDisk(p.id)),
          act('pencil', 'Переименовать', async () => {
            const nm = await promptDialog('Переименовать проект', 'Новое название:', p.name, { validate: validateName });
            if (!nm || nm === p.name) return;
            await VFS.rename(p.id, nm);
            const rec = await getRecent(); const r = rec.find(x => x.vpid === p.id); if (r) { r.name = nm; await IDB.set('recent', rec); }
            if (isCur) { state.project.name = nm; state.project.root.name = nm; renderTree(); updateTitle(); }
            render(); renderWelcome();
          }),
          act('trash', 'Удалить проект', async () => {
            if (!(await confirmDialog('Удалить проект', `Проект «${p.name}» и все его файлы будут удалены из браузера безвозвратно. Скачайте ZIP, если нужна копия.`, { okLabel: 'Удалить', danger: true }))) return;
            if (isCur && !(await closeProject())) return;
            await VFS.remove(p.id); IDB.del('gh:vp:' + p.id);
            const rec = await getRecent(); const r = rec.find(x => x.vpid === p.id); if (r) await removeRecent(r.id);
            toast('Проект удалён', 'ok', 1400);
            render(); renderWelcome();
          }, true)));
      list.append(row);
    }
  };
  await render();
  const note = el('div', { class: 'pm-note', html: 'Проекты хранятся в памяти этого браузера (IndexedDB) и привязаны к адресу, с которого открыт CodePad. Очистка данных сайта удалит их — <b>скачивайте ZIP для резервной копии</b>.' });
  await openModal({
    title: 'Мои проекты в браузере', width: 640, body: el('div', null, list, note),
    onOpen: ({ close }) => { closeFn = () => close(null); },
    buttons: [
      { label: 'Импорт ZIP…', icon: 'package', onClick: () => { setTimeout(() => importZipProject(), 0); return true; } },
      { label: 'Импорт папки…', icon: 'upload', onClick: () => { setTimeout(() => importFolderProject(), 0); return true; } },
      { spacer: true },
      { label: 'Новый проект', icon: 'plus', primary: true, onClick: () => { setTimeout(() => newProjectDialog(), 0); return true; } },
    ]
  });
}

async function createFromEntries(name, entries) {
  const files = {}, dirs = [];
  for (const e of entries) { if (!e.path) continue; if (e.dir) dirs.push(e.path); else files[e.path] = e.data; }
  const id = await VFS.create(name, files, { dirs, template: 'import' });
  const h = await VFS.open(id);
  await openProject(h, { restore: false });
  const main = ['index.html', 'README.md', 'readme.md'].find(p => files[p]);
  if (main) await openFileByPath(main);
  toast(`Импортировано файлов: ${Object.keys(files).length}`, 'ok', 2000);
}
async function importZipProject(file) {
  if (!file) { const fs = await pickFiles({ multiple: false, accept: '.zip,application/zip' }); file = fs[0]; }
  if (!file) return;
  try {
    const all = await ZIP.unpack(new Uint8Array(await file.arrayBuffer()));
    const { entries, root } = ZIP.stripCommonRoot(all);
    if (!entries.some(e => !e.dir)) { toast('В архиве нет файлов', 'warn'); return; }
    const existing = await VFS.list();
    const name = await promptDialog('Импорт ZIP', 'Название проекта:', projectNameFree(root || stemOf(file.name), existing), { validate: validateName, okLabel: 'Импортировать', hint: `Файлов в архиве: ${entries.filter(e => !e.dir).length}` });
    if (!name) return;
    await createFromEntries(name, entries);
  } catch (e) { toast('Не удалось открыть архив: ' + e.message, 'error', 5000); }
}
async function importFolderProject() {
  const files = await pickFiles({ directory: true });
  if (!files.length) return;
  const root = (files[0].webkitRelativePath || '').split('/')[0] || 'Папка';
  const entries = [];
  for (const f of files) {
    const rel = (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name;
    if (rel.split('/').some(s => IGNORED_DIRS.has(s))) continue;
    entries.push({ path: rel, data: new Uint8Array(await f.arrayBuffer()) });
  }
  const existing = await VFS.list();
  const name = await promptDialog('Импорт папки', 'Название проекта:', projectNameFree(root, existing), { validate: validateName, okLabel: 'Импортировать', hint: `Файлов: ${entries.length}. Копия папки будет храниться в браузере.` });
  if (!name) return;
  await createFromEntries(name, entries);
}

/** Копия проекта из браузера в папку на диске */
async function exportProjectToDisk(vpid) {
  if (!hasFS) { infoNoFS(); return; }
  vpid = vpid || (state.project && state.project.handle.isVirtual ? state.project.handle.projectId : null);
  if (!vpid) return;
  const src = await VFS.open(vpid);
  let parent;
  try { parent = await window.showDirectoryPicker({ id: 'codepad-export', mode: 'readwrite' }); }
  catch (e) { if (e.name !== 'AbortError') toast(e.message, 'error'); return; }
  try {
    const name = src.name;
    if (await entryExists(parent, name) && !(await confirmDialog('Папка уже есть', `В выбранном месте уже есть «${name}». Записать файлы проекта в неё (одноимённые файлы будут заменены)?`, { okLabel: 'Записать' }))) return;
    const dest = await parent.getDirectoryHandle(name, { create: true });
    const entries = await collectZipEntries(src);
    for (const e of entries) {
      if (!e.data) { let h = dest; for (const s of e.path.split('/').filter(Boolean)) h = await h.getDirectoryHandle(s, { create: true }); continue; }
      await writeFileAt(dest, e.path, e.data);
    }
    const r = await choiceDialog('Сохранено на диск', `Проект записан в папку «${name}» (${entries.length} ${plural(entries.length, 'файл', 'файла', 'файлов')}). Открыть эту папку и дальше работать с файлами на диске?`,
      [{ label: 'Остаться в браузере', value: null }, { label: 'Открыть папку', value: 'open', primary: true }]);
    if (r === 'open') await openProject(dest);
  } catch (e) { toast('Не удалось сохранить на диск: ' + e.message, 'error', 5000); }
}
