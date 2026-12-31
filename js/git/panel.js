/* ============================================================
   GitHub в интерфейсе: вкладка «GitHub» в боковой панели,
   подключение токена, открытие репозитория, публикация,
   список изменений, отправка и получение, строка состояния
   ============================================================ */
const git = { link: null, status: null, busy: false, token: 0, error: null };

/* ---------- Окно хода операции ---------- */
function progressDialog(title) {
  const text = el('div', { class: 'modal-text', text: 'Подождите…' });
  let closeFn = null;
  openModal({ title, width: 420, body: el('div', { class: 'gh-progress' }, el('div', { class: 'boot-spinner' }), text), autofocus: false, onOpen: ({ close }) => { closeFn = close; } });
  return { set: t => { text.textContent = t; }, close: () => closeFn && closeFn(null) };
}

/* ---------- Подключение ---------- */
async function ghConnectDialog() {
  const inp = el('input', { class: 'cp-input', type: 'password', placeholder: 'github_pat_… или ghp_…', autocomplete: 'off', spellcheck: 'false' });
  inp.value = ghToken();
  const remember = el('input', { type: 'checkbox', checked: LS.get('ghToken', '') || !ghToken() ? true : null });
  const res = el('div', { class: 'ai-test' });
  const check = el('button', { class: 'btn', type: 'button', html: icon('zap') + '<span>Проверить</span>' });
  check.addEventListener('click', async () => {
    res.className = 'ai-test'; res.textContent = 'Проверяю…';
    try { const u = await gh('/user', { token: inp.value.trim() }); res.className = 'ai-test ok'; res.textContent = `✓ Вы вошли как ${u.login}${u.name ? ' (' + u.name + ')' : ''}`; }
    catch (e) { res.className = 'ai-test err'; res.textContent = e.message; }
  });
  const body = el('div', null,
    el('div', { class: 'modal-text', style: { marginBottom: '12px' } }, 'CodePad работает с GitHub напрямую через API — без git и командной строки. Нужен ', el('b', { text: 'токен доступа' }), ' — он хранится только в этом браузере.'),
    el('label', { class: 'field-label', text: 'Токен GitHub' }),
    el('div', { class: 'ai-key-row' }, inp, el('button', { class: 'btn', type: 'button', title: 'Показать / скрыть', html: icon('eye'), onclick: () => { inp.type = inp.type === 'password' ? 'text' : 'password'; } })),
    el('div', { class: 'gh-help' },
      el('b', { text: 'Как получить токен:' }),
      el('ol', null,
        el('li', null, 'Быстрый способ — ', el('a', { href: 'https://github.com/settings/tokens/new?scopes=repo&description=CodePad', target: '_blank', rel: 'noopener', text: 'классический токен с правом repo' }), ': срок действия, «Generate token», скопировать.'),
        el('li', null, 'Безопаснее — ', el('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener', text: 'fine-grained токен' }), ': выберите репозитории и дайте права Contents — Read and write. Чтобы создавать новые репозитории — доступ «All repositories» и Administration — Read and write; для включения сайтов — Pages — Read and write.'))),
    el('label', { class: 'check', style: { marginTop: '10px' } }, remember, el('span', { text: 'Запомнить токен в этом браузере (иначе — до закрытия вкладки)' })),
    el('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', marginTop: '10px', flexWrap: 'wrap' } }, check, res));
  const ok = await openModal({
    title: 'Подключение GitHub', width: 580, body, autofocus: false,
    onOpen: () => setTimeout(() => inp.focus(), 40),
    buttons: [
      ghToken() ? { label: 'Отключить', danger: true, value: 'off' } : null,
      { spacer: true }, { label: 'Отмена', value: null },
      { label: 'Сохранить', primary: true, onClick: async () => {
        const t = inp.value.trim();
        if (!t) { inp.focus(); return false; }
        try { const u = await gh('/user', { token: t }); LS.set('ghUser', { login: u.login, name: u.name || '', avatar: u.avatar_url }); }
        catch (e) { res.className = 'ai-test err'; res.textContent = e.message; return false; }
        ghSetToken(t, remember.checked);
        return 'ok';
      } },
    ].filter(Boolean)
  });
  if (ok === 'off') { ghSetToken(''); LS.del('ghUser'); toast('GitHub отключён', 'info', 1500); }
  else if (ok === 'ok') toast('GitHub подключён: ' + (LS.get('ghUser', {}).login || ''), 'ok', 1800);
  gitRender();
  gitStatusSoon();
}

/* ---------- Открыть репозиторий ---------- */
function ghParseRepo(s) {
  s = (s || '').trim().replace(/\.git$/, '');
  const m = /github\.com[/:]([^/\s]+)\/([^/\s#?]+)/.exec(s) || /^([\w.-]+)\/([\w.-]+)$/.exec(s);
  return m ? { owner: m[1], repo: m[2] } : null;
}
async function ghOpenRepoDialog() {
  if (!ghConnected()) { await ghConnectDialog(); if (!ghConnected()) return; }
  let repos = [], sel = null, where = 'browser';
  const filter = el('input', { class: 'cp-input', type: 'text', placeholder: 'Поиск по вашим репозиториям или ссылка https://github.com/владелец/репозиторий', spellcheck: 'false', autocomplete: 'off' });
  const list = el('div', { class: 'gh-repos' }, el('div', { class: 'rp-empty', text: 'Загружаю список репозиториев…' }));
  const branchSel = el('select', { class: 'cp-input', disabled: true }, el('option', { text: 'ветка по умолчанию' }));
  const render = () => {
    const q = filter.value.trim().toLowerCase();
    list.innerHTML = '';
    const ext = ghParseRepo(filter.value);
    const items = repos.filter(r => !q || ext || r.full_name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q)).slice(0, 100);
    if (ext && !repos.some(r => r.full_name.toLowerCase() === (ext.owner + '/' + ext.repo).toLowerCase())) items.unshift({ full_name: ext.owner + '/' + ext.repo, owner: { login: ext.owner }, name: ext.repo, description: 'по ссылке', external: true });
    if (!items.length) list.append(el('div', { class: 'rp-empty', text: repos.length ? 'Ничего не найдено' : 'Репозиториев нет — создайте проект и опубликуйте его' }));
    for (const r of items) {
      const row = el('div', { class: 'gh-repo' + (sel && sel.full_name === r.full_name ? ' on' : '') },
        el('span', { class: 'ol-ic', html: icon(r.private ? 'key' : 'github') }),
        el('div', { class: 'gh-repo-main' }, el('div', { class: 'gh-repo-name', text: r.full_name }), r.description ? el('div', { class: 'gh-repo-desc', text: r.description }) : null),
        r.private ? el('span', { class: 'recent-kind', text: 'приватный' }) : null,
        r.pushed_at ? el('span', { class: 'recent-time', text: fmtDate(r.pushed_at) }) : null);
      row.addEventListener('click', () => { sel = r; render(); loadBranches(); });
      row.addEventListener('dblclick', () => { sel = r; $('.modal .btn-primary') && $('.modal .btn-primary').click(); });
      list.append(row);
    }
  };
  const loadBranches = async () => {
    branchSel.innerHTML = ''; branchSel.disabled = true;
    branchSel.append(el('option', { value: '', text: 'загружаю ветки…' }));
    try {
      const r = sel;
      const [info, br] = await Promise.all([gh(`/repos/${ghEnc(r.owner.login)}/${ghEnc(r.name)}`), gh(`/repos/${ghEnc(r.owner.login)}/${ghEnc(r.name)}/branches?per_page=100`)]);
      if (sel !== r) return;
      branchSel.innerHTML = '';
      const names = br.map(b => b.name).sort((a, b) => (a === info.default_branch ? -1 : b === info.default_branch ? 1 : a.localeCompare(b)));
      for (const n of names) branchSel.append(el('option', { value: n, text: n + (n === info.default_branch ? ' (основная)' : '') }));
      if (!names.length) branchSel.append(el('option', { value: '', text: 'репозиторий пуст' }));
      branchSel.disabled = names.length < 2;
    } catch (e) { branchSel.innerHTML = ''; branchSel.append(el('option', { value: '', text: 'не удалось загрузить ветки' })); }
  };
  filter.addEventListener('input', debounce(render, 150));
  const loc = (id, title, text, disabled) => {
    const r = el('label', { class: 'loc' + (where === id ? ' on' : ''), style: disabled ? { opacity: .5, pointerEvents: 'none' } : null },
      el('input', { type: 'radio', name: 'ghloc', value: id, checked: where === id || null, disabled: disabled || null }),
      el('div', null, el('b', { text: title }), el('span', { text: text })));
    r.querySelector('input').addEventListener('change', () => { where = id; $$('.loc', locRow).forEach(x => x.classList.toggle('on', x.querySelector('input').checked)); });
    return r;
  };
  const locRow = el('div', { class: 'loc-row' },
    loc('browser', 'В браузере', 'Копия хранится здесь, работает везде.'),
    loc('disk', 'В папке на компьютере', hasFS ? 'Выберите место — внутри появится папка репозитория.' : 'Нужен Chrome или Edge', !hasFS));
  const body = el('div', null, filter, list, el('div', { class: 'gh-row2' }, el('div', null, el('label', { class: 'field-label', text: 'Ветка' }), branchSel)), el('label', { class: 'field-label', text: 'Где хранить' }), locRow);
  const p = openModal({
    title: 'Открыть репозиторий GitHub', width: 640, body, autofocus: false,
    onOpen: () => setTimeout(() => filter.focus(), 40),
    buttons: [{ label: 'Отмена', value: null }, { label: 'Открыть', primary: true, onClick: async () => {
      if (!sel) { const ext = ghParseRepo(filter.value); if (ext) sel = { full_name: ext.owner + '/' + ext.repo, owner: { login: ext.owner }, name: ext.repo }; }
      if (!sel) { toast('Выберите репозиторий', 'info'); return false; }
      let parentDir = null;
      if (where === 'disk') { try { parentDir = await window.showDirectoryPicker({ id: 'codepad-clone', mode: 'readwrite' }); } catch { return false; } }
      return { owner: sel.owner.login, repo: sel.name, branch: branchSel.value || null, where, parentDir };
    } }]
  });
  try { repos = await gh('/user/repos?per_page=100&sort=pushed'); } catch (e) { list.innerHTML = ''; list.append(el('div', { class: 'json-err-msg', text: e.message })); }
  render();
  const choice = await p;
  if (!choice) return;
  if (state.project && !(await closeProject())) return;
  const pr = progressDialog('Открываю ' + choice.owner + '/' + choice.repo);
  try {
    const r = await ghClone(Object.assign(choice, { onStep: pr.set }));
    pr.close();
    if (r) {
      toast(`Репозиторий открыт: ${r.count} ${plural(r.count, 'файл', 'файла', 'файлов')}` + (r.skipped.length ? `, пропущено больших или служебных: ${r.skipped.length}` : ''), 'ok', 3500);
      settings.sidebar = true; saveSettings(); applyLayout(); showSidebarTab('git');
    }
  } catch (e) { pr.close(); toast(e.message, 'error', 7000); }
}

/* ---------- Опубликовать проект ---------- */
async function ghPublishDialog() {
  if (!state.project) { toast('Сначала откройте или создайте проект', 'info'); return; }
  if (!ghConnected()) { await ghConnectDialog(); if (!ghConnected()) return; }
  if (await ghLink()) { toast('Проект уже связан с GitHub', 'info'); return; }
  const idx = await getFileIndex();
  const isSite = idx.some(f => f.path === 'index.html');
  const name = el('input', { class: 'cp-input', type: 'text', spellcheck: 'false', autocomplete: 'off' });
  name.value = ghRepoName(state.project.name);
  const desc = el('input', { class: 'cp-input', type: 'text', placeholder: 'Необязательно' });
  const priv = el('input', { type: 'checkbox', checked: isSite ? null : true });
  const pages = el('input', { type: 'checkbox', checked: isSite || null });
  const err = el('div', { class: 'field-err' });
  const user = LS.get('ghUser', {}).login || 'вы';
  const preview = el('div', { class: 'field-hint' });
  const upd = () => { preview.textContent = `github.com/${user}/${name.value || '…'}` + (pages.checked ? ` · сайт: ${user.toLowerCase()}.github.io/${name.value || '…'}/` : ''); };
  name.addEventListener('input', upd); pages.addEventListener('change', upd); upd();
  const res = await openModal({
    title: 'Опубликовать проект на GitHub', width: 540, autofocus: false,
    body: el('div', null,
      el('label', { class: 'field-label', text: 'Название репозитория' }), name, preview, err,
      el('label', { class: 'field-label', text: 'Описание' }), desc,
      el('label', { class: 'check', style: { marginTop: '12px' } }, priv, el('span', { text: 'Приватный — виден только вам' })),
      el('label', { class: 'check' }, pages, el('span', { text: 'Включить сайт GitHub Pages (для проектов с index.html)' })),
      el('div', { class: 'field-hint', style: { marginTop: '10px' }, text: `Будет создан новый репозиторий, и все файлы проекта (${idx.length}) отправятся в него первым коммитом. Сайт GitHub Pages на бесплатном тарифе работает только для публичных репозиториев.` })),
    onOpen: () => setTimeout(() => { name.focus(); name.select(); }, 40),
    buttons: [{ label: 'Отмена', value: null }, { label: 'Опубликовать', primary: true, onClick: () => {
      const v = name.value.trim();
      if (!/^[A-Za-z0-9._-]{1,100}$/.test(v)) { err.textContent = 'Только латинские буквы, цифры, точка, дефис и подчёркивание'; name.focus(); return false; }
      return { name: v, description: desc.value.trim(), isPrivate: priv.checked, pages: pages.checked };
    } }]
  });
  if (!res) return;
  if (!(await ghSaveDirty())) return;
  const pr = progressDialog('Публикация на GitHub');
  git.busy = true;
  try {
    const r = await ghPublish(Object.assign(res, { onStep: pr.set }));
    git.busy = false; pr.close();
    await gitRefresh();
    const links = el('div', { class: 'modal-text' },
      el('div', null, 'Репозиторий: ', el('a', { href: r.url, target: '_blank', rel: 'noopener', text: r.url })),
      r.pagesUrl ? el('div', { style: { marginTop: '8px' } }, 'Сайт: ', el('a', { href: r.pagesUrl, target: '_blank', rel: 'noopener', text: r.pagesUrl }), el('div', { class: 'field-hint', text: 'Первая сборка сайта занимает 1–2 минуты.' })) : null,
      r.pagesError ? el('div', { class: 'field-err', style: { marginTop: '8px' }, text: 'Сайт не включился: ' + r.pagesError }) : null);
    openModal({ title: 'Проект опубликован', width: 520, body: links, buttons: [{ label: 'Готово', primary: true, value: null }] });
  } catch (e) { git.busy = false; pr.close(); toast(e.message, 'error', 8000); await gitRefresh(); }
}

/* ---------- Отправить / получить ---------- */
async function ghSaveDirty() {
  if (!state.project) return true;
  const dirty = state.tabs.filter(t => isDirty(t) && t.projectId === state.project.id);
  if (!dirty.length) return true;
  const r = await choiceDialog('Несохранённые изменения', `Есть несохранённые файлы (${dirty.map(t => t.name).slice(0, 4).join(', ')}${dirty.length > 4 ? '…' : ''}). На GitHub уходят только сохранённые файлы. Сохранить их?`,
    [{ label: 'Отмена', value: null }, { spacer: true }, { label: 'Без них', value: 'skip' }, { label: 'Сохранить', value: 'save', primary: true }]);
  if (!r) return false;
  if (r === 'save') for (const t of dirty) if (!(await saveTab(t))) return false;
  return true;
}
async function gitPush() {
  if (git.busy) return;
  const link = await ghLink();
  if (!link) { ghPublishDialog(); return; }
  if (!(await ghSaveDirty())) return;
  const msgEl = $('#ghMsg');
  let message = msgEl ? msgEl.value.trim() : '';
  if (!message) {
    const st = git.status || (await ghStatus(link));
    const ch = st.changes || [];
    const auto = ch.length === 1 ? `${{ A: 'Добавлен', M: 'Изменён', D: 'Удалён' }[ch[0].kind]} ${ch[0].path}` : `Изменения: ${ch.length} ${plural(ch.length, 'файл', 'файла', 'файлов')}`;
    message = await promptDialog('Отправить на GitHub', 'Описание изменений (сообщение коммита):', auto, { okLabel: 'Отправить' });
    if (!message) return;
  }
  git.busy = true; gitRender();
  const setStep = t => { const s = $('#ghStep'); if (s) s.textContent = t; };
  try {
    const r = await ghPush(message, { onStep: setStep });
    if (r.nothing) toast('Нет изменений для отправки', 'info', 1600);
    else {
      if (msgEl) msgEl.value = '';
      toast(`Отправлено на GitHub: ${r.count} ${plural(r.count, 'файл', 'файла', 'файлов')}` + (r.pulled ? `, получено с GitHub: ${r.pulled}` : ''), 'ok', 3000);
    }
  } catch (e) { toast(e.message, e.status === 'conflict' ? 'warn' : 'error', 9000); }
  git.busy = false;
  await gitRefresh();
}
async function gitPull() {
  if (git.busy) return;
  if (!(await ghLink())) return;
  if (!(await ghSaveDirty())) return;
  git.busy = true; gitRender();
  const setStep = t => { const s = $('#ghStep'); if (s) s.textContent = t; };
  try {
    const r = await ghPull({ onStep: setStep });
    if (r.upToDate) toast('Всё актуально — на GitHub нет новых изменений', 'ok', 1800);
    else if (r.conflicts.length) toast(`Получено файлов: ${r.applied.length}. Конфликт в ${r.conflicts.length}: ${r.conflicts.slice(0, 3).join(', ')} — оставлена ваша версия, сравните её с GitHub в списке изменений`, 'warn', 10000);
    else toast(`Получено с GitHub: ${r.applied.length} ${plural(r.applied.length, 'файл', 'файла', 'файлов')}`, 'ok', 2500);
  } catch (e) { toast(e.message, 'error', 8000); }
  git.busy = false;
  await gitRefresh();
}
async function gitShowChange(c) {
  const link = git.link;
  if (!link) return;
  if (c.kind === 'A') { openFileByPath(c.path); return; }
  try {
    const base = await ghBlob(link.owner, link.repo, link.files[c.path].sha);
    const left = { kind: 'bytes', bytes: base, name: c.path, tab: null, title: c.path + ' — на GitHub' };
    if (c.kind === 'D') { openDiff(left, { kind: 'text', text: '', name: c.path, tab: null, title: 'удалён здесь' }, { readOnly: true }); return; }
    const tab = await openFileByPath(c.path);
    if (tab) openDiff(Object.assign(left, { tab }), { kind: 'tab', tab, title: c.path + ' — здесь' });
  } catch (e) { toast(e.message, 'error', 6000); }
}
async function gitRevert(c) {
  const what = { A: 'Удалить новый файл', M: 'Вернуть версию с GitHub для', D: 'Восстановить' }[c.kind];
  if (!(await confirmDialog('Отменить изменения', `${what} «${c.path}»? Ваши правки в этом файле будут потеряны.`, { okLabel: 'Отменить изменения', danger: true }))) return;
  const tab = findTabByPath(c.path);
  if (tab && c.kind === 'A') await closeTab(tab, { force: true });
  try { await ghRevert(c.path); toast('Изменения отменены: ' + c.path, 'ok', 1500); } catch (e) { toast(e.message, 'error'); }
  await gitRefresh();
}

/* ---------- Состояние и отрисовка вкладки ---------- */
async function gitRefresh() {
  const token = ++git.token;
  git.link = state.project ? await ghLink() : null;
  git.status = null; git.error = null;
  gitRender();
  if (git.link && state.project) {
    try { const st = await ghStatus(git.link); if (token === git.token) git.status = st; }
    catch (e) { if (token === git.token) git.error = e.message; }
  }
  if (token === git.token) { gitRender(); gitRenderStatusbar(); }
}
const gitStatusSoon = debounce(() => { if (state.project) gitRefresh(); }, 1200);
function gitOnProjectChange() { git.link = null; git.status = null; gitRefresh(); }

function gitRender() {
  const pane = $('#paneGit');
  if (!pane) return;
  pane.innerHTML = '';
  const user = LS.get('ghUser', null);
  const head = el('div', { class: 'gh-head' });
  if (ghConnected() && user) {
    head.append(user.avatar ? el('img', { class: 'gh-avatar', src: user.avatar + '&s=48', alt: '' }) : el('span', { class: 'ol-ic', html: icon('github') }),
      el('div', { class: 'gh-user' }, el('b', { text: user.login }), el('span', { text: 'подключён' })),
      el('button', { class: 'icon-btn', type: 'button', title: 'Подключение GitHub', html: icon('settings'), onclick: () => ghConnectDialog() }));
  }
  if (!ghConnected()) {
    pane.append(el('div', { class: 'cp-empty' },
      el('div', { class: 'empty-ic', html: icon('github') }),
      el('div', { class: 'empty-title', text: 'GitHub не подключён' }),
      el('div', { class: 'empty-text', text: 'Подключите свой аккаунт токеном — и открывайте репозитории как проекты, отправляйте изменения и публикуйте сайты на GitHub Pages прямо отсюда.' }),
      el('button', { class: 'btn btn-primary', type: 'button', html: icon('github') + '<span>Подключить GitHub</span>', onclick: () => ghConnectDialog() })));
    if (git.link) pane.append(el('div', { class: 'cp-empty small', text: `Этот проект связан с ${git.link.owner}/${git.link.repo}. Подключите токен, чтобы отправлять и получать изменения.` }));
    return;
  }
  pane.append(head);
  const L = git.link;
  if (!state.project || !L) {
    const box = el('div', { class: 'gh-actions' });
    if (state.project) box.append(el('div', { class: 'cp-empty small', text: `Проект «${state.project.name}» пока не на GitHub.` }),
      el('button', { class: 'btn btn-primary btn-block', type: 'button', html: icon('cloud-up') + '<span>Опубликовать проект на GitHub…</span>', onclick: () => ghPublishDialog() }));
    else box.append(el('div', { class: 'cp-empty small', text: 'Откройте репозиторий — он станет проектом: правьте файлы и отправляйте изменения обратно.' }));
    box.append(el('button', { class: 'btn btn-block' + (state.project ? '' : ' btn-primary'), type: 'button', html: icon('github') + '<span>Открыть репозиторий…</span>', onclick: () => ghOpenRepoDialog() }));
    pane.append(box);
    return;
  }
  // связанный проект
  const repoUrl = L.htmlUrl || `https://github.com/${L.owner}/${L.repo}`;
  pane.append(el('div', { class: 'gh-repo-card' },
    el('div', { class: 'gh-repo-line' }, el('span', { class: 'ol-ic', html: icon(L.private ? 'key' : 'github') }),
      el('a', { class: 'gh-repo-link', href: repoUrl, target: '_blank', rel: 'noopener', title: 'Открыть на GitHub', text: `${L.owner}/${L.repo}` })),
    el('div', { class: 'gh-meta' },
      el('span', { class: 'gh-branch', html: icon('git-branch') + `<span>${escHtml(L.branch)}</span>` }),
      el('span', { text: L.head ? 'коммит ' + L.head.slice(0, 7) : 'пустой репозиторий' }),
      L.synced ? el('span', { text: 'синхр. ' + fmtDate(L.synced) }) : null),
    el('div', { class: 'gh-btns' },
      el('button', { class: 'btn btn-sm', type: 'button', disabled: git.busy || null, title: 'Забрать новые изменения с GitHub (pull)', html: icon('cloud-down') + '<span>Получить</span>', onclick: () => gitPull() }),
      el('button', { class: 'btn btn-sm', type: 'button', disabled: git.busy || null, title: 'Обновить список изменений', html: icon('refresh'), onclick: () => gitRefresh() }),
      el('button', { class: 'btn btn-sm', type: 'button', title: 'Ещё', html: icon('more'), onclick: e => gitMoreMenu(e.currentTarget) }))));
  if (git.busy) { pane.append(el('div', { class: 'gh-busy' }, el('div', { class: 'boot-spinner' }), el('span', { id: 'ghStep', text: 'Работаю с GitHub…' }))); return; }
  if (git.error) pane.append(el('div', { class: 'json-err-msg', style: { padding: '8px 12px' }, text: git.error }));
  const st = git.status;
  const changes = st ? st.changes : null;
  const msg = el('textarea', { class: 'cp-input', id: 'ghMsg', rows: '2', placeholder: 'Что изменено (сообщение коммита)' });
  msg.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); gitPush(); } });
  const n = changes ? changes.length : 0;
  pane.append(el('div', { class: 'gh-commit' }, msg,
    el('button', { class: 'btn btn-primary btn-block', type: 'button', disabled: !n || null, html: icon('cloud-up') + `<span>Отправить на GitHub${n ? ' (' + n + ')' : ''}</span>`, title: 'Коммит и отправка (Ctrl+Enter в поле сообщения)', onclick: () => gitPush() })));
  const list = el('div', { class: 'gh-changes' });
  if (!changes) list.append(el('div', { class: 'rp-empty', text: 'Проверяю изменения…' }));
  else if (!changes.length) list.append(el('div', { class: 'rp-empty', html: icon('check') + ' Изменений нет — всё совпадает с GitHub' }));
  else {
    list.append(el('div', { class: 'rp-sec-head' }, el('span', { text: 'Изменения' }), el('span', { class: 'cp-count', text: n })));
    const conflicts = new Set(L.conflicts || []);
    for (const c of changes) {
      const row = el('div', { class: 'gh-change k' + c.kind + (conflicts.has(c.path) ? ' conflict' : ''), title: c.path + ({ A: ' — новый файл', M: ' — изменён', D: ' — удалён' })[c.kind] + (conflicts.has(c.path) ? '. На GitHub этот файл тоже менялся — сравните перед отправкой' : '') },
        el('span', { class: 'badge', text: badgeFor(c.path), style: { '--bc': `var(${colorVarFor(c.path)})` } }),
        el('span', { class: 'gh-name', text: baseName(c.path) }),
        el('span', { class: 'gh-dir', text: dirOf(c.path) }),
        el('span', { class: 'gh-kind', text: c.kind === 'A' ? 'Н' : c.kind === 'M' ? 'И' : 'У' }));
      const rev = el('button', { class: 'icon-btn gh-rev', type: 'button', title: 'Отменить изменения в этом файле', html: icon('undo') });
      rev.addEventListener('click', e => { e.stopPropagation(); gitRevert(c); });
      row.insertBefore(rev, row.lastChild);
      row.addEventListener('click', () => gitShowChange(c));
      list.append(row);
    }
  }
  pane.append(list);
}
function gitMoreMenu(anchor) {
  const L = git.link;
  showMenu([
    { label: 'Открыть репозиторий на GitHub', icon: 'external', run: () => window.open(L.htmlUrl || `https://github.com/${L.owner}/${L.repo}`, '_blank', 'noopener') },
    { label: 'История коммитов на GitHub', icon: 'git-commit', run: () => window.open(`https://github.com/${L.owner}/${L.repo}/commits/${encodeURIComponent(L.branch)}`, '_blank', 'noopener') },
    { label: 'Включить сайт GitHub Pages', icon: 'globe', run: async () => {
      try { const r = await ghEnablePages(); toast((r.existed ? 'Сайт уже включён: ' : 'Сайт включается (1–2 минуты): ') + r.url, 'ok', 6000); window.open(r.url, '_blank', 'noopener'); }
      catch (e) { toast(e.message, 'error', 8000); }
    } },
    { sep: true },
    { label: 'Открыть другой репозиторий…', icon: 'github', run: () => ghOpenRepoDialog() },
    { label: 'Отвязать проект от GitHub', icon: 'x', danger: true, run: async () => {
      if (!(await confirmDialog('Отвязать от GitHub', `Проект перестанет быть связан с ${L.owner}/${L.repo}. Файлы останутся, репозиторий на GitHub не изменится.`, { okLabel: 'Отвязать', danger: true }))) return;
      await ghUnlink(); gitRefresh();
    } },
  ], { anchor, owner: anchor, align: 'right', minWidth: 260 });
}
function gitRenderStatusbar() {
  const b = $('#sbGit');
  if (!b) return;
  const L = state.project ? git.link : null;
  b.hidden = !L;
  if (!L) return;
  const n = git.status ? git.status.changes.length : 0;
  b.innerHTML = icon('git-branch') + `<span>${escHtml(L.branch)}${n ? ' · ' + n + ' ' + plural(n, 'изменение', 'изменения', 'изменений') : ''}</span>`;
  b.title = `${L.owner}/${L.repo} — ${n ? 'есть неотправленные изменения' : 'всё отправлено'}. Нажмите, чтобы открыть вкладку GitHub`;
  b.classList.toggle('sb-dirty', !!n);
}
