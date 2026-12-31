/* ============================================================
   Проекты в браузере (IndexedDB).
   Отдают «дескрипторы» с тем же интерфейсом, что и File System Access API
   (entries, getFile, createWritable, getFileHandle, removeEntry, move…),
   поэтому весь остальной код работает с ними так же, как с папкой на диске.
   Хранение: 'vp:<id>' — описание проекта и список папок,
             'vf:<id>:<путь>' — содержимое файла { data, lm }.
   ============================================================ */
const VFS = (() => {
  const META = id => 'vp:' + id;
  const FILE = (id, path) => 'vf:' + id + ':' + path;
  const fsErr = (name, msg) => Object.assign(new Error(msg || name), { name });
  const opened = new Map(); // id → проект (одни и те же узлы для всех вкладок)

  const dirNode = (name, parent) => ({ kind: 'directory', name, parent, children: new Map() });
  const fileNode = (name, parent, data, lm) => ({ kind: 'file', name, parent, data: data || new Uint8Array(0), lm: lm || Date.now() });
  function pathOf(node) { const s = []; for (let n = node; n && n.parent; n = n.parent) s.unshift(n.name); return s.join('/'); }
  function alive(node) { for (let n = node; n.parent; n = n.parent) if (n.parent.children.get(n.name) !== n) return false; return true; }
  function checkName(name) {
    if (!name || /[\\/]/.test(name) || name === '.' || name === '..') throw fsErr('TypeError', 'Недопустимое имя: ' + name);
  }
  function* walk(node) { for (const c of node.children.values()) { yield c; if (c.kind === 'directory') yield* walk(c); } }
  function toBytes(d) {
    if (d instanceof Uint8Array) return d;
    if (d instanceof ArrayBuffer) return new Uint8Array(d);
    if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    return new TextEncoder().encode(String(d));
  }

  async function saveMeta(p) {
    const dirs = [];
    let files = 0, size = 0;
    for (const n of walk(p.root)) { if (n.kind === 'directory') dirs.push(pathOf(n)); else { files++; size += n.data.length; } }
    p.updated = Date.now();
    await IDB.put(META(p.id), { id: p.id, name: p.name, created: p.created, updated: p.updated, template: p.template || '', dirs, files, size });
  }
  async function saveFile(p, node) { await IDB.put(FILE(p.id, pathOf(node)), { data: node.data, lm: node.lm }); }

  class VFileHandle {
    constructor(node, p) { this.kind = 'file'; this.isVirtual = true; this._n = node; this._p = p; }
    get name() { return this._n.name; }
    async getFile() {
      if (!alive(this._n)) throw fsErr('NotFoundError', 'Файл не найден');
      return new File([this._n.data], this._n.name, { lastModified: this._n.lm, type: mimeOf(this._n.name) });
    }
    async createWritable() {
      const n = this._n, p = this._p, chunks = [];
      return {
        async write(d) { chunks.push(d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : toBytes(d)); },
        async close() {
          if (!alive(n)) throw fsErr('NotFoundError', 'Файл был удалён');
          const len = chunks.reduce((a, c) => a + c.length, 0), out = new Uint8Array(len);
          let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
          n.data = out; n.lm = Date.now();
          await saveFile(p, n); await saveMeta(p);
        },
        async abort() { chunks.length = 0; },
      };
    }
    async move(a, b) { await moveNode(this, a, b); }
    async isSameEntry(o) { return !!o && o._n === this._n; }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
  }

  class VDirHandle {
    constructor(node, p) { this.kind = 'directory'; this.isVirtual = true; this._n = node; this._p = p; }
    get name() { return this._n.parent ? this._n.name : this._p.name; }
    get projectId() { return this._p.id; }
    async *entries() {
      for (const [k, v] of [...this._n.children]) yield [k, v.kind === 'file' ? new VFileHandle(v, this._p) : new VDirHandle(v, this._p)];
    }
    async *keys() { for (const k of [...this._n.children.keys()]) yield k; }
    async *values() { for await (const [, v] of this.entries()) yield v; }
    async getFileHandle(name, o = {}) {
      checkName(name);
      let v = this._n.children.get(name);
      if (!v) {
        if (!o.create) throw fsErr('NotFoundError', 'Файл не найден: ' + name);
        v = fileNode(name, this._n);
        this._n.children.set(name, v);
        await saveFile(this._p, v); await saveMeta(this._p);
      }
      if (v.kind !== 'file') throw fsErr('TypeMismatchError', name + ' — это папка');
      return new VFileHandle(v, this._p);
    }
    async getDirectoryHandle(name, o = {}) {
      checkName(name);
      let v = this._n.children.get(name);
      if (!v) {
        if (!o.create) throw fsErr('NotFoundError', 'Папка не найдена: ' + name);
        v = dirNode(name, this._n);
        this._n.children.set(name, v);
        await saveMeta(this._p);
      }
      if (v.kind !== 'directory') throw fsErr('TypeMismatchError', name + ' — это файл');
      return new VDirHandle(v, this._p);
    }
    async removeEntry(name, o = {}) {
      const v = this._n.children.get(name);
      if (!v) throw fsErr('NotFoundError', 'Не найдено: ' + name);
      if (v.kind === 'directory' && v.children.size && !o.recursive) throw fsErr('InvalidModificationError', 'Папка не пуста');
      const ops = [];
      if (v.kind === 'file') ops.push(['del', FILE(this._p.id, pathOf(v))]);
      else for (const c of walk(v)) if (c.kind === 'file') ops.push(['del', FILE(this._p.id, pathOf(c))]);
      this._n.children.delete(name);
      if (ops.length) await IDB.batch(ops);
      await saveMeta(this._p);
    }
    async resolve(h) {
      if (!h || !h._n || h._p !== this._p) return null;
      const segs = [];
      for (let n = h._n; n; n = n.parent) { if (n === this._n) return segs; segs.unshift(n.name); }
      return null;
    }
    async move(a, b) { await moveNode(this, a, b); }
    async isSameEntry(o) { return !!o && o._n === this._n; }
    async queryPermission() { return 'granted'; }
    async requestPermission() { return 'granted'; }
  }

  /** Переименование/перемещение: move(новоеИмя) или move(папка, новоеИмя) */
  async function moveNode(h, a, b) {
    const n = h._n, p = h._p;
    if (!n.parent) throw fsErr('InvalidModificationError', 'Корень проекта нельзя переместить');
    const dest = a && a._n ? a._n : n.parent;
    const name = typeof a === 'string' ? a : (b || n.name);
    checkName(name);
    if (dest.kind !== 'directory') throw fsErr('TypeMismatchError');
    for (let d = dest; d; d = d.parent) if (d === n) throw fsErr('InvalidModificationError', 'Нельзя переместить папку внутрь самой себя');
    const existing = dest.children.get(name);
    if (existing && existing !== n) throw fsErr('InvalidModificationError', 'Имя «' + name + '» уже занято');
    const files = n.kind === 'file' ? [n] : [...walk(n)].filter(x => x.kind === 'file');
    const oldKeys = files.map(f => FILE(p.id, pathOf(f)));
    n.parent.children.delete(n.name);
    n.name = name; n.parent = dest;
    dest.children.set(name, n);
    const ops = oldKeys.map(k => ['del', k]);
    for (const f of files) ops.push(['set', FILE(p.id, pathOf(f)), { data: f.data, lm: f.lm }]);
    if (ops.length) await IDB.batch(ops);
    await saveMeta(p);
  }

  /* ---------- Работа с проектами ---------- */
  async function list() {
    const metas = (await IDB.entries('vp:')).map(([, v]) => v).filter(Boolean);
    return metas.sort((a, b) => (b.updated || 0) - (a.updated || 0));
  }
  async function open(id) {
    if (opened.has(id)) return new VDirHandle(opened.get(id).root, opened.get(id));
    const meta = await IDB.get(META(id));
    if (!meta) return null;
    const p = { id, name: meta.name, created: meta.created, updated: meta.updated, template: meta.template, root: dirNode('', null) };
    const ensureDir = path => {
      let d = p.root;
      for (const s of path.split('/').filter(Boolean)) {
        let c = d.children.get(s);
        if (!c) { c = dirNode(s, d); d.children.set(s, c); }
        d = c;
      }
      return d;
    };
    for (const dp of meta.dirs || []) ensureDir(dp);
    const prefix = 'vf:' + id + ':';
    for (const [k, v] of await IDB.entries(prefix)) {
      const path = k.slice(prefix.length);
      const d = ensureDir(dirOf(path));
      const name = baseName(path);
      d.children.set(name, fileNode(name, d, toBytes(v.data || new Uint8Array(0)), v.lm));
    }
    opened.set(id, p);
    return new VDirHandle(p.root, p);
  }
  /** files: { 'путь/файл': Uint8Array | string }, dirs: ['путь/папка'] */
  async function create(name, files = {}, { template = '', dirs = [] } = {}) {
    const id = uid();
    const now = Date.now();
    const ops = [];
    const allDirs = new Set(dirs.map(d => normalizePath(d)).filter(Boolean));
    let count = 0, size = 0;
    for (const [path0, data] of Object.entries(files)) {
      const path = normalizePath(path0);
      if (!path) continue;
      const bytes = toBytes(data);
      ops.push(['set', FILE(id, path), { data: bytes, lm: now }]);
      count++; size += bytes.length;
      for (let d = dirOf(path); d; d = dirOf(d)) allDirs.add(d);
    }
    ops.push(['set', META(id), { id, name, created: now, updated: now, template, dirs: [...allDirs].sort(), files: count, size }]);
    await IDB.batch(ops);
    return id;
  }
  async function remove(id) {
    opened.delete(id);
    await IDB.delPrefix('vf:' + id + ':');
    await IDB.delPrefix('hist:p:vp:' + id + ':'); // и история версий его файлов
    await IDB.del(META(id));
  }
  async function rename(id, name) {
    const meta = await IDB.get(META(id));
    if (!meta) return;
    meta.name = name; meta.updated = Date.now();
    await IDB.put(META(id), meta);
    if (opened.has(id)) opened.get(id).name = name;
  }
  async function info(id) { return IDB.get(META(id)); }
  const isVirtual = h => !!(h && h.isVirtual);

  return { list, open, create, remove, rename, info, isVirtual };
})();
