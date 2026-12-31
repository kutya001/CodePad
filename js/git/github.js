/* ============================================================
   GitHub: токен, REST API, связь проекта с репозиторием,
   статус изменений, отправка (commit + push), получение (pull),
   открытие репозитория как проекта, публикация нового репозитория.
   Работает напрямую из браузера через api.github.com (без git и сервера).
   ============================================================ */
const GH_API = 'https://api.github.com';
const GH_VERSION = '2026-03-10';
const GH_MAX_FILE = 50 * 1024 * 1024;      // GitHub не принимает файлы больше 100 МБ и предупреждает после 50 МБ
const GH_CLONE_MAX_FILE = 20 * 1024 * 1024;

/* ---------- Токен ---------- */
function ghToken() { return SS.get('ghToken', '') || LS.get('ghToken', '') || ''; }
function ghSetToken(token, remember) {
  LS.del('ghToken'); SS.del('ghToken');
  if (token) (remember ? LS : SS).set('ghToken', token);
}
function ghConnected() { return !!ghToken(); }

class GhError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
const ghEnc = s => s.split('/').map(encodeURIComponent).join('/');

async function gh(path, { method = 'GET', body, token, fresh = false } = {}) {
  token = token || ghToken();
  if (!token) throw new GhError('GitHub не подключён — укажите токен (GitHub → Подключить).', 401);
  const headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': GH_VERSION };
  if (body) headers['Content-Type'] = 'application/json';
  const url = GH_API + path + (fresh ? (path.includes('?') ? '&' : '?') + '_=' + Date.now() : '');
  let res;
  try { res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) { throw new GhError('Нет связи с api.github.com — проверьте интернет или ограничения корпоративной сети.', 0); }
  if (res.status === 204) return null;
  let j = null;
  try { j = await res.json(); } catch { }
  if (!res.ok) throw ghHttpError(res, j);
  return j;
}
function ghHttpError(res, j) {
  const msg = (j && j.message) || '';
  const limited = res.headers.get('x-ratelimit-remaining') === '0';
  const hint = limited ? 'Превышен лимит запросов к GitHub — подождите около часа.' : ({
    401: 'Токен GitHub не подошёл или истёк — создайте новый и вставьте его в настройках GitHub.',
    403: 'Нет прав: токену не хватает доступа к этому репозиторию или разрешения (нужно Contents: Read and write).',
    404: 'Не найдено: репозитория или ветки нет, либо у токена нет к ним доступа.',
    409: 'Репозиторий пуст или занят другой операцией.',
    422: 'GitHub отклонил запрос.',
    451: 'Операция недоступна по требованиям законодательства.',
  }[res.status] || `Ошибка GitHub ${res.status}.`);
  return new GhError(hint + (msg ? '\nОтвет GitHub: ' + msg : ''), res.status);
}

/* ---------- Git: хеш объекта и данные ---------- */
async function gitBlobSha(bytes) {
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const buf = new Uint8Array(head.length + bytes.length);
  buf.set(head); buf.set(bytes, head.length);
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', buf));
  let s = ''; for (const b of d) s += b.toString(16).padStart(2, '0');
  return s;
}
function base64ToBytes(b64) {
  const bin = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function ghPool(items, n, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } });
  await Promise.all(workers);
}
const ghBlobCache = new Map();
async function ghBlob(owner, repo, sha) {
  if (ghBlobCache.has(sha)) return ghBlobCache.get(sha);
  const j = await gh(`/repos/${ghEnc(owner)}/${ghEnc(repo)}/git/blobs/${sha}`);
  const bytes = base64ToBytes(j.content || '');
  if (bytes.length < 2 * 1024 * 1024) { ghBlobCache.set(sha, bytes); if (ghBlobCache.size > 300) ghBlobCache.delete(ghBlobCache.keys().next().value); }
  return bytes;
}
/** Состояние ветки на GitHub: последний коммит, дерево, файлы {путь: {sha, mode, size}} */
async function ghRemoteState(owner, repo, branch) {
  const R = `/repos/${ghEnc(owner)}/${ghEnc(repo)}`;
  let ref;
  try { ref = await gh(`${R}/git/ref/heads/${ghEnc(branch)}`, { fresh: true }); }
  catch (e) { if (e.status === 409) return { head: null, tree: null, files: {}, empty: true }; throw e; }
  const head = ref.object.sha;
  const commit = await gh(`${R}/git/commits/${head}`);
  const tree = await gh(`${R}/git/trees/${commit.tree.sha}?recursive=1`);
  if (tree.truncated) throw new GhError('Репозиторий слишком большой для работы из браузера (больше 100 000 файлов).', 0);
  const files = {};
  for (const e of tree.tree) if (e.type === 'blob' && e.mode !== '120000') files[e.path] = { sha: e.sha, mode: e.mode, size: e.size || 0 };
  return { head, tree: commit.tree.sha, files, date: commit.committer && commit.committer.date, message: commit.message };
}
function ghChangedPaths(a, b) {
  const s = new Set();
  for (const p in a) if (!b[p] || b[p].sha !== a[p].sha) s.add(p);
  for (const p in b) if (!a[p]) s.add(p);
  return s;
}

/* ---------- Связь проекта с репозиторием ---------- */
const ghLinkKey = id => 'gh:' + id;
async function ghLink() { return state.project ? (await IDB.get(ghLinkKey(state.project.id))) || null : null; }
async function ghSaveLink(link, projectId) { await IDB.put(ghLinkKey(projectId || state.project.id), link); }
async function ghUnlink() { if (state.project) await IDB.del(ghLinkKey(state.project.id)); }

/* ---------- .gitignore: последнее подошедшее правило решает, «!» возвращает файл ---------- */
function ghIgnoreMatcher(text) {
  const rules = [];
  for (let line of (text || '').split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    const neg = line.startsWith('!'); if (neg) line = line.slice(1);
    const dirOnly = line.endsWith('/');
    let pat = line.replace(/\/+$/, '');
    const anchored = pat.includes('/');
    pat = pat.replace(/^\//, '');
    let src = '';
    for (let i = 0; i < pat.length; i++) {
      const c = pat[i];
      if (c === '*' && pat[i + 1] === '*') { i++; if (pat[i + 1] === '/') { i++; src += '(?:.*/)?'; } else src += '.*'; }
      else if (c === '*') src += '[^/]*';
      else if (c === '?') src += '[^/]';
      else if (c === '[') { const e = pat.indexOf(']', i + 2); if (e < 0) src += '\\['; else { src += '[' + pat.slice(i + 1, e).replace(/^!/, '^').replace(/\\/g, '\\\\') + ']'; i = e; } }
      else src += c.replace(/[.+^${}()|\]\\]/g, '\\$&');
    }
    try { rules.push({ re: new RegExp('^' + src + '$'), anchored, dirOnly, neg }); } catch { /* непонятное правило пропускаем */ }
  }
  return path => {
    const segs = path.split('/');
    for (let k = 1; k <= segs.length; k++) {
      const sub = segs.slice(0, k).join('/'), isDir = k < segs.length;
      let hit = false;
      for (const r of rules) if ((isDir || !r.dirOnly) && r.re.test(r.anchored ? sub : segs[k - 1])) hit = !r.neg;
      if (hit) return true;
    }
    return false;
  };
}
const ghIsSkipped = (link, p) => p.split('/').some(s => IGNORED_DIRS.has(s)) || (link.skipped || []).includes(p);

/* ---------- Статус: что изменено относительно последней синхронизации ---------- */
const ghShaCache = new Map();   // путь → {lm, size, sha}
/** Файл точно как на диске: в своей кодировке и без несохранённых правок */
async function ghDiskBytes(path) {
  const f = await (await resolveFileHandle(path)).getFile();
  return new Uint8Array(await f.arrayBuffer());
}
async function ghLocalFiles() {
  const out = new Map();
  const files = [];
  for await (const f of walkFiles(state.project.handle, 20000, { strict: true })) files.push(f);
  await ghPool(files, 8, async f => {
    try {
      const file = await f.handle.getFile();
      const key = (state.project.id) + ':' + f.path;
      const c = ghShaCache.get(key);
      if (c && c.lm === file.lastModified && c.size === file.size) { out.set(f.path, { sha: c.sha, size: file.size, handle: f.handle }); return; }
      const sha = await gitBlobSha(new Uint8Array(await file.arrayBuffer()));
      ghShaCache.set(key, { lm: file.lastModified, size: file.size, sha });
      out.set(f.path, { sha, size: file.size, handle: f.handle });
    } catch { // пропустить нельзя: файл сочтут удалённым и уберут с GitHub
      throw new GhError('Не удалось прочитать ' + f.path + ' — возможно, файл занят другой программой. Закройте её и повторите.', 0);
    }
  });
  return out;
}
/** Изменения: [{path, kind: 'A'|'M'|'D', size}] */
async function ghStatus(link) {
  const local = await ghLocalFiles();
  const ignoreText = local.has('.gitignore') ? await readProjectText('.gitignore') : '';
  const ignored = ghIgnoreMatcher(ignoreText);
  const changes = [];
  for (const [p, l] of local) {
    const b = link.files[p];
    if (!b) { if (!ignored(p)) changes.push({ path: p, kind: 'A', size: l.size }); }
    else if (b.sha !== l.sha) changes.push({ path: p, kind: 'M', size: l.size });
  }
  for (const p in link.files) if (!local.has(p) && !ghIsSkipped(link, p)) changes.push({ path: p, kind: 'D', size: 0 });
  changes.sort((a, b) => a.path.localeCompare(b.path, 'ru', { numeric: true }));
  return { changes, local };
}

/* ---------- Запись файлов в проект ---------- */
async function ghWriteLocal(path, bytes) { await writeFileAt(state.project.handle, path, bytes); }
async function ghDeleteLocal(path) {
  try { const dir = await resolveDirHandle(dirOf(path)); await dir.removeEntry(baseName(path)); } catch { }
}
async function ghAfterLocalChanges() {
  state.fileIndex = null;
  await refreshTree();
  await checkAllExternal();
}

/** Файлы, которые здесь скрыты .gitignore, а на GitHub появились с другим содержимым: затирать их нельзя */
const ghHidden = (link, local, remote, paths) => [...paths].filter(p => local.has(p) && !link.files[p] && remote.files[p] && remote.files[p].sha !== local.get(p).sha).map(path => ({ path }));

/* ---------- Отправка: commit + push ---------- */
async function ghPush(message, { onStep } = {}) {
  const step = t => onStep && onStep(t);
  const link = await ghLink();
  if (!link) throw new GhError('Проект не связан с репозиторием GitHub.', 0);
  const pid = state.project.id;
  step('Проверяю изменения…');
  const { changes, local } = await ghStatus(link);
  if (!changes.length) return { nothing: true };
  const big = changes.filter(c => c.size > GH_MAX_FILE);
  if (big.length) throw new GhError('Слишком большие файлы для GitHub (больше 50 МБ): ' + big.map(c => c.path).join(', '), 0);
  const { owner, repo, branch } = link;
  const R = `/repos/${ghEnc(owner)}/${ghEnc(repo)}`;
  step('Смотрю, что на GitHub…');
  let remote = await ghRemoteState(owner, repo, branch);
  if (remote.empty) {
    // в пустой репозиторий первый коммит создаётся через Contents API
    const first = changes.find(c => c.kind !== 'D');
    const bytes = await ghDiskBytes(first.path);
    step('Создаю первый коммит…');
    await gh(`${R}/contents/${ghEnc(first.path)}`, { method: 'PUT', body: { message, content: bytesToBase64(bytes), branch } });
    remote = await ghRemoteState(owner, repo, branch);
    link.files = {}; link.head = remote.head;
  }
  // если на GitHub появились новые коммиты — можно отправить, только если они не трогают те же файлы
  const remoteChanged = remote.head !== link.head ? ghChangedPaths(link.files, remote.files) : new Set();
  const same = c => c.kind === 'D' ? !remote.files[c.path] : !!(remote.files[c.path] && local.get(c.path) && local.get(c.path).sha === remote.files[c.path].sha);
  const overlap = changes.filter(c => remoteChanged.has(c.path) && !same(c)).concat(ghHidden(link, local, remote, remoteChanged));
  if (overlap.length) {
    throw new GhError(`Эти файлы изменены и здесь, и на GitHub: ${overlap.slice(0, 5).map(c => c.path).join(', ')}${overlap.length > 5 ? '…' : ''}.\nСначала нажмите «Получить» — ваши правки сохранятся, а затем отправьте снова.`, 'conflict');
  }
  const entries = [];
  let done = 0;
  const uploads = changes.filter(c => c.kind !== 'D');
  await ghPool(uploads, 4, async c => {
    let bytes;
    try { bytes = await ghDiskBytes(c.path); } catch { throw new GhError('Не удалось прочитать ' + c.path, 0); }
    const blob = await gh(`${R}/git/blobs`, { method: 'POST', body: { content: bytesToBase64(bytes), encoding: 'base64' } });
    const mode = (remote.files[c.path] || link.files[c.path] || {}).mode || '100644';
    entries.push({ path: c.path, mode, type: 'blob', sha: blob.sha });
    step(`Загружаю файлы: ${++done} из ${uploads.length}`);
  });
  for (const c of changes) if (c.kind === 'D' && remote.files[c.path]) entries.push({ path: c.path, mode: remote.files[c.path].mode, type: 'blob', sha: null });
  if (!entries.length) { await ghPull({ onStep }); return { nothing: true }; } // те же правки уже есть на GitHub
  step('Создаю коммит…');
  const tree = await gh(`${R}/git/trees`, { method: 'POST', body: { base_tree: remote.tree, tree: entries } });
  const commit = await gh(`${R}/git/commits`, { method: 'POST', body: { message, tree: tree.sha, parents: [remote.head] } });
  step('Обновляю ветку…');
  await gh(`${R}/git/refs/heads/${ghEnc(branch)}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
  // новая база = файлы GitHub + наши изменения
  const files = Object.assign({}, remote.files);
  for (const e of entries) { if (e.sha === null) delete files[e.path]; else files[e.path] = { sha: e.sha, mode: e.mode, size: 0 }; }
  // чужие изменения с GitHub (другие файлы) забираем в проект, чтобы не откатить их следующей отправкой
  const pulled = [...remoteChanged].filter(p => !changes.some(c => c.path === p) && !ghIsSkipped(link, p));
  if (pulled.length) {
    step('Получаю изменения с GitHub…');
    await ghPool(pulled, 6, async p => { if (remote.files[p]) await ghWriteLocal(p, await ghBlob(owner, repo, remote.files[p].sha)); else await ghDeleteLocal(p); });
  }
  Object.assign(link, { head: commit.sha, tree: tree.sha, files, synced: Date.now(), lastMessage: message });
  await ghSaveLink(link, pid);
  if (pulled.length) await ghAfterLocalChanges();
  return { commit: commit.sha, count: changes.length, pulled: pulled.length, url: `https://github.com/${owner}/${repo}/commit/${commit.sha}` };
}

/* ---------- Получение: pull ---------- */
async function ghPull({ onStep } = {}) {
  const step = t => onStep && onStep(t);
  const link = await ghLink();
  if (!link) throw new GhError('Проект не связан с репозиторием GitHub.', 0);
  const pid = state.project.id;
  step('Смотрю, что на GitHub…');
  const remote = await ghRemoteState(link.owner, link.repo, link.branch);
  if (remote.head === link.head) return { upToDate: true };
  step('Сравниваю с вашими правками…');
  const { changes, local } = await ghStatus(link);
  const localChanged = new Set(changes.map(c => c.path));
  for (const c of ghHidden(link, local, remote, ghChangedPaths(link.files, remote.files))) localChanged.add(c.path);
  const remoteChanged = [...ghChangedPaths(link.files, remote.files)].filter(p => !ghIsSkipped(link, p));
  const conflicts = [], applied = [];
  const todo = [];
  for (const p of remoteChanged) {
    if (localChanged.has(p)) {
      const l = local.get(p), r = remote.files[p];
      if ((l && r && l.sha === r.sha) || (!l && !r)) continue;   // одинаковые правки — не конфликт
      conflicts.push(p);
      continue;
    }
    todo.push(p);
  }
  let done = 0;
  await ghPool(todo, 6, async p => {
    if (remote.files[p]) await ghWriteLocal(p, await ghBlob(link.owner, link.repo, remote.files[p].sha));
    else await ghDeleteLocal(p);
    applied.push(p);
    step(`Обновляю файлы: ${++done} из ${todo.length}`);
  });
  Object.assign(link, { head: remote.head, tree: remote.tree, files: remote.files, synced: Date.now(), conflicts });
  await ghSaveLink(link, pid);
  await ghAfterLocalChanges();
  return { applied, conflicts };
}

/* ---------- Отменить локальные изменения файла ---------- */
async function ghRevert(path) {
  const link = await ghLink();
  const b = link && link.files[path];
  if (b) await ghWriteLocal(path, await ghBlob(link.owner, link.repo, b.sha));
  else await ghDeleteLocal(path);
  await ghAfterLocalChanges();
}

/* ---------- Открыть репозиторий как проект ---------- */
/** parentDir — папка на компьютере (для where = 'disk'); выбирается заранее, по нажатию пользователя */
async function ghClone({ owner, repo, branch, where = 'browser', parentDir = null, onStep }) {
  const step = t => onStep && onStep(t);
  step('Получаю сведения о репозитории…');
  const info = await gh(`/repos/${ghEnc(owner)}/${ghEnc(repo)}`);
  branch = branch || info.default_branch;
  step('Читаю список файлов…');
  const remote = await ghRemoteState(info.owner.login, info.name, branch);
  const all = Object.keys(remote.files);
  const skipped = all.filter(p => remote.files[p].size > GH_CLONE_MAX_FILE || p.split('/').some(s => IGNORED_DIRS.has(s)));
  const paths = all.filter(p => !skipped.includes(p));
  if (paths.length > 3000) throw new GhError(`В репозитории ${paths.length} файлов — это слишком много для работы из браузера (до 3000).`, 0);
  const files = {};
  let done = 0;
  await ghPool(paths, 8, async p => {
    files[p] = await ghBlob(info.owner.login, info.name, remote.files[p].sha);
    step(`Загружаю файлы: ${++done} из ${paths.length}`);
  });
  const link = {
    owner: info.owner.login, repo: info.name, branch, defaultBranch: info.default_branch, private: !!info.private,
    htmlUrl: info.html_url, head: remote.head, tree: remote.tree, files: remote.files, skipped, synced: Date.now(),
  };
  step('Сохраняю проект…');
  let handle;
  if (where === 'disk' && parentDir) {
    if (await entryExists(parentDir, info.name) && !(await confirmDialog('Папка уже есть', `В выбранном месте уже есть «${info.name}». Записать файлы репозитория в неё?`, { okLabel: 'Записать' }))) return null;
    handle = await parentDir.getDirectoryHandle(info.name, { create: true });
    for (const p of paths) await writeFileAt(handle, p, files[p]);
  } else {
    const id = await VFS.create(projectNameFree(info.name, await VFS.list()), files, { template: 'github' });
    handle = await VFS.open(id);
  }
  const entry = await addRecent(handle);
  await ghSaveLink(link, entry.id);
  await openProject(handle, { restore: false });
  const main = ['README.md', 'readme.md', 'index.html'].find(p => files[p]);
  if (main) await openFileByPath(main);
  return { link, count: paths.length, skipped };
}

/* ---------- Опубликовать проект в новом репозитории ---------- */
const GH_TRANSLIT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', ң: 'n', ө: 'o', ү: 'u' };
function ghRepoName(name) {
  return (name || 'project').toLowerCase().split('').map(c => GH_TRANSLIT[c] != null ? GH_TRANSLIT[c] : c).join('')
    .replace(/[^a-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'project';
}
async function ghPublish({ name, description, isPrivate, pages, onStep }) {
  const step = t => onStep && onStep(t);
  step('Создаю репозиторий…');
  const repo = await gh('/user/repos', { method: 'POST', body: { name, description: description || undefined, private: !!isPrivate, auto_init: true } });
  const owner = repo.owner.login, branch = repo.default_branch || 'main';
  // первый коммит (README) GitHub создаёт сразу, но иногда с задержкой
  let remote = null;
  for (let i = 0; i < 8; i++) {
    try { remote = await ghRemoteState(owner, repo.name, branch); if (!remote.empty) break; } catch (e) { if (e.status !== 404 && e.status !== 409) throw e; }
    await sleep(800);
  }
  if (!remote || remote.empty) throw new GhError('Репозиторий создан, но GitHub ещё не подготовил ветку — подождите минуту и нажмите «Отправить».', 0);
  const link = { owner, repo: repo.name, branch, defaultBranch: branch, private: !!repo.private, htmlUrl: repo.html_url, head: remote.head, tree: remote.tree, files: remote.files, skipped: [], synced: Date.now() };
  await ghSaveLink(link);
  // README из GitHub берём в проект, только если своего нет
  if (remote.files['README.md'] && !(await projectFileExists('README.md'))) { await ghWriteLocal('README.md', await ghBlob(owner, repo.name, remote.files['README.md'].sha)); await ghAfterLocalChanges(); }
  const r = await ghPush('Первая версия проекта из CodePad', { onStep });
  let pagesUrl = null, pagesError = null;
  if (pages) {
    step('Включаю GitHub Pages…');
    try { const pg = await gh(`/repos/${ghEnc(owner)}/${ghEnc(repo.name)}/pages`, { method: 'POST', body: { source: { branch, path: '/' } } }); pagesUrl = (pg && pg.html_url) || `https://${owner}.github.io/${repo.name}/`; }
    catch (e) { pagesError = e.message; }
  }
  return { link, url: repo.html_url, pagesUrl, pagesError, count: r.count || 0 };
}
async function ghEnablePages() {
  const link = await ghLink();
  if (!link) return;
  try { const pg = await gh(`/repos/${ghEnc(link.owner)}/${ghEnc(link.repo)}/pages`); return { url: pg.html_url, existed: true }; } catch (e) { if (e.status !== 404) throw e; }
  const pg = await gh(`/repos/${ghEnc(link.owner)}/${ghEnc(link.repo)}/pages`, { method: 'POST', body: { source: { branch: link.branch, path: '/' } } });
  return { url: (pg && pg.html_url) || `https://${link.owner}.github.io/${link.repo}/` };
}
