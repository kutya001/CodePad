/* ============================================================
   Конструктор HTML: мост внутри холста.
   designFrameMain превращается в текст (toString) и выполняется
   в iframe с песочницей без allow-same-origin: доступа к окну
   приложения, хранилищу и ключам у него нет, связь — только
   postMessage с токеном. Скрипты самой страницы не выполняются
   (CSP: script-src 'nonce-…'). Поэтому здесь нельзя пользоваться
   ничем из других файлов: всё нужное приходит в cfg.
   ============================================================ */
function designFrameMain(cfg, nameOf, canContain) {
  'use strict';
  const T = cfg.token, D = document, root = D.documentElement;
  const post = (type, data) => parent.postMessage(Object.assign({ __codepad: T, type }, data), '*');
  const touchy = cfg.touch;
  let zoom = 1, ver = 0, sel = null, hover = null, edit = null, drag = null, queued = null, clean = false, multi = 0;
  const INLINE = /^(b|i|em|strong|span|small|mark|u|s|sub|sup|br|code|abbr|time|font|tspan|text|bdi|wbr|del|ins|q|cite|kbd)$/;
  const VOIDS = /^(img|input|br|hr|video|audio|iframe|select|textarea|svg|canvas|progress|meter|embed|object|picture|source|track)$/;
  const tagOf = e => e.localName;
  const idOf = e => e ? +e.getAttribute('data-dz') : -1;
  const byId = id => D.querySelector(`[data-dz="${id}"]`);
  const isOwn = e => e.nodeType === 1 && e.hasAttribute('data-dz-own');
  const kids = e => [...e.children].filter(c => c.hasAttribute('data-dz') && !/^(script|style|link|meta|title|template|noscript|base)$/.test(tagOf(c)));
  const shown = e => { const r = e.getBoundingClientRect(); return r.width || r.height ? r : null; };
  const labelOf = e => nameOf(tagOf(e), e.getAttribute('class') || '');

  /* ---------- Обновление документа без перезагрузки ---------- */
  const sig = n => n.nodeType === 1 ? n.outerHTML.replace(/ data-dz="\d+"/g, '') : n.nodeType + ':' + n.data;
  function syncIds(a, b) { // одинаковые деревья: переносим только номера
    if (a.nodeType !== 1) return;
    const v = b.getAttribute('data-dz'); if (v != null && a.getAttribute('data-dz') !== v) a.setAttribute('data-dz', v);
    let x = a.firstChild, y = b.firstChild;
    while (x && y) { syncIds(x, y); x = x.nextSibling; y = y.nextSibling; }
  }
  function syncAttrs(a, b) {
    for (const t of [...a.attributes]) if (!b.hasAttribute(t.name) && !(t.name === 'open' && a.localName === 'details')) a.removeAttribute(t.name);
    for (const t of b.attributes) if (a.getAttribute(t.name) !== t.value) { try { a.setAttributeNS(t.namespaceURI, t.name, t.value); } catch (e) { } }
    if (a.localName === 'input') { a.checked = b.hasAttribute('checked'); if (a.type !== 'file') a.value = b.getAttribute('value') || ''; }
  }
  function morphNode(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
    if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return true; }
    syncAttrs(a, b); morphKids(a, b); return true;
  }
  function morphKids(a, b) {
    const old = [...a.childNodes].filter(n => !isOwn(n)), next = [...b.childNodes];
    let s = 0, e1 = old.length, e2 = next.length;
    const so = old.map(sig), sn = next.map(sig);
    while (s < e1 && s < e2 && so[s] === sn[s]) { syncIds(old[s], next[s]); s++; }
    while (e1 > s && e2 > s && so[e1 - 1] === sn[e2 - 1]) { e1--; e2--; syncIds(old[e1], next[e2]); }
    const mid = old.slice(s, e1), used = new Set();
    const anchor = old[e1] || [...a.childNodes].find(n => isOwn(n)) || null;
    let at = mid[0] || anchor;
    const step = () => { while (at && at !== anchor && used.has(at)) at = at.nextSibling; };
    const same = e2 - s === mid.length;
    for (let i = s; i < e2; i++) {
      const n = next[i];
      let hit = mid.find((m, k) => !used.has(m) && so[s + k] === sn[i]);
      if (!hit) {
        const rest = new Set(sn.slice(i + 1, e2));
        hit = same && !used.has(mid[i - s]) && mid[i - s].nodeName === n.nodeName && !rest.has(so[i]) ? mid[i - s] : mid.find((m, k) => !used.has(m) && m.nodeName === n.nodeName && !rest.has(so[s + k]));
      }
      step();
      if (hit) {
        used.add(hit);
        if (hit !== at) a.insertBefore(hit, at); else at = at.nextSibling;
        if (so[old.indexOf(hit)] === sn[i]) syncIds(hit, n); else morphNode(hit, n);
      } else a.insertBefore(D.importNode(n, true), at);
    }
    for (const m of mid) if (!used.has(m)) m.remove();
  }
  function setHtml(m) {
    const doc = new DOMParser().parseFromString(m.html, 'text/html');
    ver = m.ver;
    live.textContent = '';
    if (m.fresh) { D.head.querySelectorAll(':scope > :not([data-dz-own])').forEach(n => n.remove()); D.body.replaceChildren(); }
    syncRoot(root, doc.documentElement); morphKids(D.head, doc.head);
    syncRoot(D.body, doc.body); morphKids(D.body, doc.body);
    for (const e of D.querySelectorAll('style[media^="dz-"]')) e.remove();
    hover = null;
    sel = m.sel != null ? byId(m.sel) : null;
    if (sel) revealHidden(sel);
    if (m.fresh) scrollTo(m.scroll ? m.scroll[0] : 0, m.scroll ? m.scroll[1] : 0);
    else if (m.reveal && sel) sel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    empty = !kids(D.body).length && !D.body.textContent.trim();
    report(); layout();
  }
  function syncRoot(a, b) {
    for (const t of [...a.attributes]) if (!b.hasAttribute(t.name)) a.removeAttribute(t.name);
    for (const t of b.attributes) if (a.getAttribute(t.name) !== t.value) a.setAttribute(t.name, t.value);
  }
  let empty = false;

  /* ---------- Скрытое содержимое: раскрывашки, окна, вкладки ---------- */
  const opened = new Set();
  function revealHidden(e) {
    const chain = []; for (let p = e; p && p !== D.body; p = p.parentElement) chain.push(p);
    for (const p of [...opened]) if (!p.isConnected || !chain.includes(p)) { opened.delete(p); try { p.hidePopover(); } catch (x) { } }
    for (const p of chain) {
      if (p.parentElement && p.parentElement.localName === 'details' && p.localName !== 'summary') p.parentElement.open = true;
      if (p.hasAttribute('popover')) { try { if (!p.matches(':popover-open')) { p.showPopover(); toTop(); } } catch (x) { } opened.add(p); }
      if (p.localName === 'dialog' && !p.open) p.setAttribute('open', '');
      if (p.matches('.ui-tabs-page')) { const t = p.parentElement, k = [...t.querySelectorAll(':scope > .ui-tabs-page')].indexOf(p), r = t.querySelectorAll(':scope > input[type=radio]')[k]; if (r) r.checked = true; }
    }
  }

  /* ---------- Рамки, ручки, плавающая панель ---------- */
  const host = D.createElement('div'); host.setAttribute('data-dz-own', ''); host.setAttribute('popover', 'manual');
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;width:100%!important;height:100%!important;margin:0!important;padding:0!important;border:0!important;background:none!important;overflow:visible!important;pointer-events:none!important;z-index:2147483647!important;display:block!important';
  const sh = host.attachShadow({ mode: 'closed' });
  const live = D.createElement('style'); live.setAttribute('data-dz-own', '');
  const base = D.createElement('style'); base.setAttribute('data-dz-own', '');
  base.textContent = '[data-dz]{cursor:default!important}[contenteditable="true"],[contenteditable="true"] *{cursor:text!important;user-select:text!important;-webkit-user-select:text!important;outline:none}html{-webkit-touch-callout:none}*{-webkit-user-select:none;user-select:none}.dz-hold{opacity:.35!important}';
  D.head.append(base, live); root.append(host);
  const toTop = () => { try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); } catch (e) { } };
  toTop();
  const st = D.createElement('style');
  st.textContent = `*{box-sizing:border-box;margin:0}:host{--z:1}
.box{position:absolute;left:0;top:0;border:calc(1.5px*var(--z)) solid ${cfg.accent};pointer-events:none;display:none}
.hov{border-width:calc(1px*var(--z));border-style:solid;opacity:.75}
.par{border:calc(1px*var(--z)) dashed ${cfg.accent};opacity:.55}
.tag{position:absolute;left:0;top:0;display:none;transform-origin:0 0;transform:scale(var(--z));padding:1px 6px;border-radius:3px;background:${cfg.accent};color:#fff;font:600 11px/17px "Segoe UI",system-ui,sans-serif;white-space:nowrap;pointer-events:none}
.h{position:absolute;pointer-events:auto;touch-action:none;transform:scale(var(--z))}
.h::after{content:"";position:absolute;inset:0;margin:auto;background:#fff;border:1.5px solid ${cfg.accent};border-radius:3px;box-shadow:0 1px 3px rgb(0 0 0/.25)}
.e,.s,.se{width:22px;height:22px;margin:-11px 0 0 -11px}.e{cursor:ew-resize}.e::after{width:7px;height:16px}.s{cursor:ns-resize}.s::after{width:16px;height:7px}.se{cursor:nwse-resize}.se::after{width:10px;height:10px;border-radius:50%}
.p{position:absolute;pointer-events:auto;touch-action:none;background:${cfg.accent}00;transition:background .12s}.p:hover,.p.on{background:repeating-linear-gradient(45deg,${cfg.accent}55 0 calc(3px*var(--z)),${cfg.accent}22 calc(3px*var(--z)) calc(6px*var(--z)))}
.pt,.pb{cursor:ns-resize}.pl,.pr{cursor:ew-resize}
.touch .h{width:40px;height:40px;margin:-20px 0 0 -20px}.touch .e::after{width:9px;height:22px}.touch .s::after{width:22px;height:9px}.touch .se::after{width:16px;height:16px}
.bar{position:absolute;left:0;top:0;display:none;transform-origin:0 0;transform:scale(var(--z));pointer-events:auto;padding:3px;border-radius:8px;background:#1d2129;color:#eef1f6;box-shadow:0 4px 18px rgb(0 0 0/.35);font:600 12px/1 "Segoe UI",system-ui,sans-serif;white-space:nowrap;user-select:none;gap:1px;align-items:center;touch-action:manipulation}
.bar button{all:unset;display:inline-grid;grid-auto-flow:column;place-items:center;gap:5px;min-width:28px;height:28px;border-radius:5px;cursor:pointer;box-sizing:border-box;text-align:center}
.bar button:hover{background:#363c48}.bar button:focus-visible{outline:2px solid ${cfg.accent}}.bar button.on{background:${cfg.accent}}.bar button.nm{padding:0 8px;max-width:150px;overflow:hidden}
.bar svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.bar i{width:1px;height:18px;margin:0 3px;background:#444b58}
.touch .bar button{min-width:40px;height:42px}.touch .bar button.nm{max-width:calc(100vw/var(--z) - 316px);justify-content:start}.touch .bar svg{width:19px;height:19px}
.line{position:absolute;display:none;border-radius:9px;background:#ff3d81;box-shadow:0 0 0 calc(1.5px*var(--z)) #fff,0 0 calc(12px*var(--z)) #ff3d81}
.into{position:absolute;display:none;border:calc(2.5px*var(--z)) solid #ff3d81;border-radius:4px;background:rgb(255 61 129/.1)}
.chip{position:absolute;left:0;top:0;display:none;transform-origin:0 0;transform:scale(var(--z));padding:5px 10px;border-radius:6px;background:#1d2129;color:#fff;font:600 12px/16px "Segoe UI",system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 14px rgb(0 0 0/.35)}
.empty{position:absolute;inset:0;display:none;zoom:var(--z);place-content:center;justify-items:center;gap:12px;padding:20px;text-align:center;font:15px/1.5 "Segoe UI",system-ui,sans-serif;color:#5b6472;pointer-events:none}
.empty b{font-size:19px;color:#1d2430}.empty div{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;pointer-events:auto;margin-top:6px}
.empty button{all:unset;padding:11px 18px;border-radius:8px;background:${cfg.accent};color:#fff;font-weight:600;cursor:pointer}.empty button+button{background:#e8ebf0;color:#1d2430}`;
  const mk = (cls, up = sh) => { const e = D.createElement('div'); e.className = cls; up.append(e); return e; };
  sh.append(st);
  const wrap = mk(touchy ? 'touch' : ''); wrap.style.cssText = 'position:absolute;inset:0';
  const bEmpty = mk('empty', wrap), bPar = mk('box par', wrap), bHov = mk('box hov', wrap), bSel = mk('box', wrap), tHov = mk('tag', wrap), pads = ['t', 'r', 'b', 'l'].map(k => mk('p p' + k, wrap));
  const hs = { e: mk('h e', wrap), s: mk('h s', wrap), se: mk('h se', wrap) }, bInto = mk('into', wrap), bLine = mk('line', wrap), bar = mk('bar', wrap), chip = mk('chip', wrap);
  { const b = D.createElement('b'); b.textContent = 'Страница пока пустая'; const s = D.createElement('span'); s.textContent = 'Перетащите сюда блок или начните с готового'; const d = D.createElement('div');
    for (const [t, a] of [['Выбрать страницу', 'gallery'], ['Добавить блок', 'library']]) { const x = D.createElement('button'); x.textContent = t; x.onclick = () => post('act', { act: a }); d.append(x); } bEmpty.append(b, s, d); }
  const put = (b, r) => { b.style.display = 'block'; b.style.transform = `translate(${r.left}px,${r.top}px)`; b.style.width = r.width + 'px'; b.style.height = r.height + 'px'; };
  const off = (...l) => l.forEach(b => { b.style.display = 'none'; });
  const svg = n => { const s = D.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.innerHTML = cfg.icons[n] || ''; return s; };
  function button(ic, title, act, text, cls) {
    const b = D.createElement('button'); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); if (cls) b.className = cls;
    if (ic) b.append(svg(ic)); if (text) { const s = D.createElement('span'); s.textContent = text; b.append(s); }
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); });
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); if (typeof act === 'function') act(b); else { const r = b.getBoundingClientRect(); post('act', { act, id: idOf(sel), x: r.left, y: r.bottom }); } });
    bar.append(b); return b;
  }
  let barFor = null, barSize = [0, 0];
  function buildBar() {
    const key = (edit ? 'edit' : 'sel') + (sel ? idOf(sel) + labelOf(sel) + (sel.previousElementSibling ? 1 : 0) + (axisOf(sel) === 'x') : '') + touchy;
    if (key === barFor) return; barFor = key; bar.replaceChildren();
    const sep = () => bar.append(D.createElement('i'));
    if (edit) {
      button('bold', 'Жирный (Ctrl+B)', () => fmt('bold')); button('italic', 'Курсив (Ctrl+I)', () => fmt('italic')); button('link', 'Ссылка (Ctrl+K)', () => askLink());
      button('eraser', 'Убрать оформление', () => fmt('removeFormat')); sep(); button('check', 'Готово (Esc)', () => finish());
    } else if (sel) {
      const rootish = sel === D.body || sel === root, x = axisOf(sel) === 'x';
      button('dz-parent', 'Выбрать, что снаружи', 'parents', labelOf(sel), 'nm');
      if (!rootish) {
        sep();
        button(x ? 'arrow-left' : 'arrow-up', x ? 'Левее (Alt+↑)' : 'Выше (Alt+↑)', 'up'); button(x ? 'arrow-right' : 'arrow-down', x ? 'Правее (Alt+↓)' : 'Ниже (Alt+↓)', 'down');
        if (editable(sel)) button('pencil', 'Править текст (двойной щелчок)', () => startEdit(sel));
        button('copy', 'Дублировать (Ctrl+D)', 'dup'); button('trash', 'Удалить (Delete)', 'del');
      }
      sep(); button('plus', 'Вставить рядом', 'insert'); if (!rootish) button('more', 'Ещё', 'more');
    }
    bar.style.display = 'flex'; barSize = [bar.offsetWidth, bar.offsetHeight];
  }
  let last = '';
  function layout() {
    const z = 1 / zoom, W = innerWidth, H = root.clientHeight ? innerHeight : 0;
    if (sel && !sel.isConnected) sel = null;
    if (hover && !hover.isConnected) hover = null;
    const rs = sel && shown(sel), rh = hover && hover !== sel && !drag && !edit && !clean && hover !== D.body ? shown(hover) : null;
    const key = [z, W, H, clean, !!edit, !!drag, empty, sel && idOf(sel), rs && [rs.left, rs.top, rs.width, rs.height].map(v => Math.round(v * 2)).join(), rh && [rh.left, rh.top, rh.width, rh.height].map(Math.round).join(), hover && idOf(hover), resizing].join('|');
    if (key === last) return; last = key;
    host.style.setProperty('--z', z);
    bEmpty.style.display = empty && !clean && !drag ? 'grid' : 'none';
    if (rh) { put(bHov, rh); tHov.textContent = labelOf(hover); tHov.style.display = 'block'; const y = rh.top - 18 * z; tHov.style.transform = `translate(${Math.max(0, rh.left)}px,${y < 0 ? Math.max(0, rh.top) : y}px) scale(${z})`; } else off(bHov, tHov);
    if (!rs || clean) { off(bSel, bPar, bar, ...pads, ...Object.values(hs)); barFor = null; return; }
    put(bSel, rs);
    const pr = sel.parentElement && sel.parentElement !== D.body && sel !== D.body && sel !== root ? shown(sel.parentElement) : null;
    if (pr && !edit) put(bPar, pr); else off(bPar);
    const cs = getComputedStyle(sel), canSize = !edit && !drag && sel !== D.body && sel !== root && !(cs.display === 'inline' && !VOIDS.test(tagOf(sel))) && !/^(tr|td|th|tbody|thead|tfoot|option)$/.test(tagOf(sel));
    if (canSize) {
      const spot = (h, x, y) => { h.style.display = 'block'; h.style.left = Math.min(W - 4 * z, x) + 'px'; h.style.top = y + 'px'; };
      const vis = Math.min(rs.bottom, H) - Math.max(rs.top, 0);
      spot(hs.e, rs.right, Math.max(rs.top, 0) + Math.max(vis, 0) / 2); spot(hs.s, rs.left + rs.width / 2, rs.bottom); spot(hs.se, rs.right, rs.bottom);
      if (rs.width < 60 * z || rs.height < 26 * z) off(hs.s); if (rs.height < 44 * z) off(hs.e);
    } else off(...Object.values(hs));
    const P = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(cs['padding' + k]) || 0), min = (touchy ? 14 : 8) * z;
    if (canSize && rs.width > 70 * z && rs.height > 44 * z && !/^(img|svg|input|textarea|select|hr|video|iframe|details)$/.test(tagOf(sel))) {
      const g = (i, l, t, w, h) => { const s = pads[i].style; s.display = 'block'; s.left = l + 'px'; s.top = t + 'px'; s.width = Math.max(0, w) + 'px'; s.height = Math.max(0, h) + 'px'; };
      const e = 12 * z;
      g(0, rs.left + e, rs.top, rs.width - 2 * e, Math.max(P[0], min)); g(2, rs.left + e, rs.bottom - Math.max(P[2], min), rs.width - 2 * e, Math.max(P[2], min));
      g(3, rs.left, rs.top + e, Math.max(P[3], min), rs.height - 2 * e); g(1, rs.right - Math.max(P[1], min), rs.top + e, Math.max(P[1], min), rs.height - 2 * e);
      if (touchy || rs.width > W * .9 && !P[1]) off(pads[1], pads[3]); if (touchy) off(pads[0], pads[2]);
    } else off(...pads);
    if (drag || resizing) { off(bar); barFor = null; return; }
    buildBar();
    bar.style.display = 'flex';
    const bw = barSize[0] * z, bh = barSize[1] * z, gap = 8 * z;
    let y = rs.top - bh - gap; if (y < 2 * z) y = rs.bottom + gap + (canSize ? 6 * z : 0); if (y + bh > H) y = rs.top > 0 && rs.top < H ? Math.min(rs.top + gap, H - bh - gap) : gap;
    const x = Math.max(4 * z, Math.min(rs.left, W - bw - 4 * z));
    bar.style.transform = `translate(${x}px,${y}px) scale(${z})`;
  }

  /* ---------- Выбор ---------- */
  const COMP = ['display', 'position', 'color', 'backgroundColor', 'backgroundImage', 'fontSize', 'fontWeight', 'fontStyle', 'fontFamily', 'lineHeight', 'letterSpacing', 'textAlign', 'textDecorationLine', 'textTransform', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderTopStyle', 'borderTopColor', 'borderTopLeftRadius', 'boxShadow', 'opacity', 'flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'alignSelf', 'flexGrow', 'columnGap', 'rowGap', 'gridTemplateColumns', 'objectFit', 'overflowX', 'zIndex', 'top', 'right', 'bottom', 'left', 'transform', 'transitionDuration', 'width', 'height', 'minHeight', 'maxWidth', 'visibility'];
  function report() {
    if (!sel) { post('sel', { id: -1, ver }); return; }
    const cs = getComputedStyle(sel), pc = sel.parentElement ? getComputedStyle(sel.parentElement) : null, c = {}, r = sel.getBoundingClientRect();
    for (const k of COMP) c[k] = cs[k];
    post('sel', { id: idOf(sel), ver, comp: c, w: Math.round(r.width), h: Math.round(r.height), parent: pc && { display: pc.display, dir: pc.flexDirection }, natural: sel.naturalWidth ? [sel.naturalWidth, sel.naturalHeight] : null });
  }
  function select(e, quiet) {
    if (e === sel) return;
    if (edit) finish();
    sel = e; if (e) revealHidden(e);
    last = ''; layout(); if (!quiet) report();
  }
  /** Что выбрать по щелчку: самый глубокий осмысленный элемент */
  function pick(t) {
    let e = t && t.closest ? t.closest('[data-dz]') : null;
    if (!e || isOwn(e)) return D.body.hasAttribute('data-dz') ? D.body : null;
    const s = e.closest('svg'); if (s) { let q = s; while (q.parentElement && q.parentElement.closest('svg')) q = q.parentElement.closest('svg'); e = q; }
    while (INLINE.test(tagOf(e)) && !e.className && e.parentElement && e.parentElement !== D.body && e.parentElement.hasAttribute('data-dz')) e = e.parentElement;
    return e === root ? D.body : e;
  }
  const under = (x, y) => { host.style.setProperty('display', 'none', 'important'); const e = D.elementFromPoint(x, y); host.style.setProperty('display', 'block', 'important'); return e; };

  /* ---------- Правка текста ---------- */
  function editable(e) {
    if (!e || e === D.body || e === root || VOIDS.test(tagOf(e)) || /^(table|tr|tbody|thead|tfoot|ul|ol|dl|style|script)$/.test(tagOf(e)) || e.namespaceURI !== root.namespaceURI) return false;
    if (!e.textContent.trim()) return /^(p|h[1-6]|span|a|button|li|td|th|b|label|summary|figcaption|blockquote|dt|dd)$/.test(tagOf(e)) && !kids(e).length;
    return [...e.querySelectorAll('*')].every(c => INLINE.test(tagOf(c)) || /^(a|svg|img|input|path|circle|rect|line|polyline|polygon|g|ellipse)$/.test(tagOf(c)) || c.closest('svg'));
  }
  function startEdit(e, x, y, all) {
    if (!editable(e)) return false;
    if (edit) finish();
    if (e !== sel) select(e);
    edit = { el: e, before: e.innerHTML };
    for (const k of e.querySelectorAll('svg,input,select')) k.setAttribute('contenteditable', 'false');
    e.setAttribute('contenteditable', 'true'); e.focus({ preventScroll: x != null });
    const s = getSelection(); let r = null;
    if (x != null && D.caretRangeFromPoint) { r = D.caretRangeFromPoint(x, y); if (r && !e.contains(r.startContainer)) r = null; }
    if (!r) { r = D.createRange(); r.selectNodeContents(e); if (!all) r.collapse(false); }
    s.removeAllRanges(); s.addRange(r);
    post('editing', { on: true }); last = ''; layout(); return true;
  }
  function tree(n) {
    return [...n.childNodes].map(c => c.nodeType === 3 ? { t: c.data } : c.nodeType === 8 ? { cm: c.data } : c.nodeType === 1 ? { id: c.hasAttribute('data-dz') ? idOf(c) : null, tag: tagOf(c), attrs: Object.fromEntries([...c.attributes].map(a => [a.name, a.value])), c: c.closest('svg') ? [] : tree(c) } : null).filter(Boolean);
  }
  function finish(cancel) {
    if (!edit) return;
    const { el, before } = edit; edit = null;
    for (const k of el.querySelectorAll('[contenteditable="false"]')) k.removeAttribute('contenteditable');
    el.removeAttribute('contenteditable'); getSelection().removeAllRanges();
    if (cancel) { el.innerHTML = before; } else if (el.innerHTML !== before) post('text', { id: idOf(el), ver, tree: tree(el) });
    post('editing', { on: false }); last = ''; barFor = null; layout();
    if (queued) { const q = queued; queued = null; setHtml(q); }
  }
  function fmt(cmd, val) { D.execCommand('styleWithCSS', false, false); D.execCommand(cmd, false, val || null); }
  let savedRange = null;
  function askLink() {
    const s = getSelection(); if (!s.rangeCount) return;
    savedRange = s.getRangeAt(0).cloneRange();
    const n = savedRange.commonAncestorContainer, a = (n.nodeType === 1 ? n : n.parentElement).closest('a');
    if (a && edit.el.contains(a) && a !== edit.el) savedRange.selectNodeContents(a);
    edit.hold = true; post('link', { href: a ? a.getAttribute('href') : '', self: a === edit.el });
  }

  /* ---------- Куда вставить ---------- */
  const rowLike = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) * .5;
  function axisOf(e) {
    const p = e.parentElement; if (!p) return 'y';
    const r = shown(e), sib = kids(p).filter(k => k !== e && !floats(k)).map(shown).filter(Boolean);
    if (!r) return 'y';
    if (sib.length) { const n = sib.reduce((a, b) => dist(b, r.left + r.width / 2, r.top + r.height / 2) < dist(a, r.left + r.width / 2, r.top + r.height / 2) ? b : a); return rowLike(r, n) ? 'x' : 'y'; }
    const cs = getComputedStyle(p);
    return /flex/.test(cs.display) ? (cs.flexDirection.startsWith('row') ? 'x' : 'y') : /grid/.test(cs.display) ? (cs.gridTemplateColumns.split(' ').length > 1 ? 'x' : 'y') : /^inline/.test(getComputedStyle(e).display) ? 'x' : 'y';
  }
  const floats = e => /^(absolute|fixed)$/.test(getComputedStyle(e).position);
  const dist = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
  const roomy = e => !!e.querySelector(':scope > section, :scope > header, :scope > footer, :scope > main');
  function accepts(p, d) {
    if (d.el && (d.el === p || d.el.contains(p))) return false;
    if (!p.hasAttribute('data-dz') && p !== D.body || p.namespaceURI !== root.namespaceURI) return false;
    if (d.section && !(p === D.body || tagOf(p) === 'main' || roomy(p))) return false;
    if (!canContain(p === D.body ? 'body' : tagOf(p), d.tag)) return false;
    if (p.closest('a,button') && d.tags.some(t => t === 'a' || t === 'button')) return false;
    if (p.closest('form') && d.tags.includes('form')) return false;
    // абзац или подпись с одним текстом — не контейнер
    return !(kids(p).every(k => INLINE.test(tagOf(k))) && p.textContent.trim() && !INLINE.test(d.tag));
  }
  function spotAt(x, y, d) {
    let e = under(x, y); e = e && e.closest('[data-dz]');
    if (e && e.closest('svg')) { e = e.closest('svg'); }
    if (!e || e === root) e = D.body;
    if (d.el && d.el.contains(e)) e = d.el.parentElement;
    for (let c = e; c && c !== root; c = c.parentElement) {
      const p = c.parentElement, r = c.getBoundingClientRect(), can = accepts(c, d);
      if (c !== D.body && p && accepts(p, d) && !floats(c)) {
        const ax = axisOf(c), a = ax === 'x' ? (x - r.left) : (y - r.top), len = ax === 'x' ? r.width : r.height, edge = can ? Math.min(14 / zoom, len * .25) : len / 2;
        if (a < edge) return { ref: c, where: 'before', ax }; if (a >= len - edge) return { ref: c, where: 'after', ax };
      }
      if (!can) continue;
      const list = kids(c).filter(k => k !== d.el && !floats(k) && shown(k));
      if (!list.length) return { ref: c, where: 'into' };
      let best = null, bd = 1e9; for (const k of list) { const q = dist(k.getBoundingClientRect(), x, y); if (q < bd) { bd = q; best = k; } }
      const q = best.getBoundingClientRect(), ax = axisOf(best);
      return { ref: best, where: (ax === 'x' ? x < q.left + q.width / 2 : y < q.top + q.height / 2) ? 'before' : 'after', ax };
    }
    return null;
  }
  function showSpot(s) {
    off(bLine, bInto);
    if (!s) return;
    const z = 1 / zoom, r = s.ref.getBoundingClientRect(), th = 4 * z;
    if (s.where === 'into') { bInto.style.display = 'block'; Object.assign(bInto.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: Math.max(r.height, 24 * z) + 'px' }); return; }
    const p = s.ref.parentElement; if (p !== D.body) { const q = p.getBoundingClientRect(); bInto.style.display = 'block'; Object.assign(bInto.style, { left: q.left + 'px', top: q.top + 'px', width: q.width + 'px', height: q.height + 'px' }); }
    const sib = s.where === 'before' ? s.ref.previousElementSibling : s.ref.nextElementSibling, n = sib && !isOwn(sib) && shown(sib), near = n && (s.ax === 'x') === rowLike(r, n) ? n : null;
    let l, t, w, h;
    if (s.ax === 'x') { const e = s.where === 'before' ? r.left : r.right, o = near ? (s.where === 'before' ? near.right : near.left) : e; l = (e + o) / 2 - th / 2; t = r.top; w = th; h = r.height; }
    else { const e = s.where === 'before' ? r.top : r.bottom, o = near ? (s.where === 'before' ? near.bottom : near.top) : e; t = (e + o) / 2 - th / 2; l = r.left; w = r.width; h = th; }
    t = Math.max(th, Math.min(t, innerHeight - th * 2)); l = Math.max(th / 2, Math.min(l, innerWidth - th * 1.5));
    Object.assign(bLine.style, { display: 'block', left: l + 'px', top: t + 'px', width: Math.max(w, th) + 'px', height: Math.max(h, th) + 'px' });
  }
  let edgeT = 0;
  function autoScroll(y) {
    const m = 46 / zoom, v = y < m ? -(m - y) : y > innerHeight - m ? y - (innerHeight - m) : 0;
    clearInterval(edgeT); if (v) edgeT = setInterval(() => scrollBy(0, v * .35), 16);
  }
  function dragMove(x, y) {
    if (!drag) return;
    drag.x = x; drag.y = y; autoScroll(y);
    let s = x < 0 || y < 0 || x > innerWidth || y > innerHeight ? null : spotAt(x, y, drag);
    if (s && drag.el && (s.ref === drag.el || s.where === 'before' && s.ref.previousElementSibling === drag.el || s.where === 'after' && s.ref.nextElementSibling === drag.el)) s = null;
    drag.spot = s; showSpot(s);
    const z = 1 / zoom; chip.style.display = drag.el ? 'block' : 'none'; chip.style.transform = `translate(${Math.min(x + 14 * z, innerWidth - chip.offsetWidth * z - 4 * z)}px,${y + 16 * z}px) scale(${z})`;
  }
  function dragStart(d) {
    if (edit) finish();
    drag = Object.assign({ spot: null }, d); hover = null;
    if (d.el) { chip.textContent = labelOf(d.el); d.el.classList.add('dz-hold'); }
    D.documentElement.style.setProperty('cursor', 'grabbing', 'important'); last = ''; layout();
  }
  function dragEnd(ok) {
    if (!drag) return; const d = drag; drag = null; clearInterval(edgeT);
    off(bLine, bInto, chip); root.style.removeProperty('cursor'); if (!root.getAttribute('style')) root.removeAttribute('style');
    if (d.el) { d.el.classList.remove('dz-hold'); if (!d.el.className) d.el.removeAttribute('class'); }
    last = ''; layout();
    const s = ok && d.spot;
    if (d.el) { if (s) post('move', { id: idOf(d.el), ref: s.ref === D.body && !s.ref.hasAttribute('data-dz') ? -1 : idOf(s.ref), where: s.where, ver }); }
    else post('dropped', { spot: s ? { ref: s.ref === D.body && !s.ref.hasAttribute('data-dz') ? -1 : idOf(s.ref), where: s.where } : null, ver });
  }

  /* ---------- Указатель ---------- */
  let down = null, resizing = 0, lpT = 0;
  addEventListener('pointerdown', e => {
    post('down');
    if (clean) return;
    multi = e.isPrimary ? 1 : multi + 1;
    if (e.target === host || e.button > 0 || !e.isPrimary) { clearTimeout(lpT); return; }
    if (edit) { if (edit.el.contains(e.target)) return; finish(); }
    const t = pick(e.target); if (!t) return;
    const inSel = sel && sel !== D.body && sel.contains(t);
    down = { x: e.clientX, y: e.clientY, t, d: inSel ? sel : t, touch: e.pointerType === 'touch', id: e.pointerId, inSel, ts: e.timeStamp };
    if (down.touch) lpT = setTimeout(() => { if (!down) return; if (down.d === D.body) { down = null; return; } down.long = true; select(down.d); if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) { } startElDrag(down.d); dragMove(down.x, down.y); }, 350);
  }, true);
  const startElDrag = e => { const tags = [tagOf(e), ...[...e.querySelectorAll('*')].map(tagOf)]; dragStart({ el: e, tag: tagOf(e), tags, section: e.matches('.ui-sec,header,footer') && e.parentElement === D.body }); };
  addEventListener('pointermove', e => {
    if (clean) return;
    if (drag && drag.el) { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true; dragMove(e.clientX, e.clientY); return; }
    if (down) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > (down.touch ? 10 : 5)) {
        clearTimeout(lpT);
        if (down.touch) { down = null; return; }
        if (down.d !== D.body) { const d = down.d; down.moved = true; select(d); startElDrag(d); try { root.setPointerCapture(e.pointerId); } catch (x) { } dragMove(e.clientX, e.clientY); } else down = null;
      }
      return;
    }
    if (!edit && e.pointerType === 'mouse' && e.target !== host) { const h = pick(e.target); if (h !== hover) hover = h; }
  }, true);
  addEventListener('pointerup', e => {
    clearTimeout(lpT); multi = 0;
    if (drag && drag.el && down && down.long && !down.moved && e.timeStamp - down.ts < 340) dragEnd(false); // касание было коротким, просто страница не успевала
    if (drag && drag.el) { const still = down && down.long && !down.moved, d = drag.el; dragEnd(!still); if (still) post('ctx', { id: idOf(d), x: e.clientX, y: e.clientY }); down = null; noClick = Date.now(); return; }
    if (!down) return;
    const { t, x, y, inSel } = down; down = null;
    if (edit) return;
    const second = t === sel || inSel && editable(sel);
    const target = inSel && editable(sel) ? sel : t;
    if (second && editable(target)) { if (/^(summary|label)$/.test(tagOf(target)) || target.closest('summary,label')) noClick = Date.now(); startEdit(target, x, y); }
    else if (second && /^(input|textarea|select|img|svg|video|iframe)$/.test(tagOf(t))) post('act', { act: 'content', id: idOf(t) });
    select(target);
  }, true);
  addEventListener('pointercancel', () => { clearTimeout(lpT); down = null; if (drag && drag.el) dragEnd(false); }, true);
  addEventListener('pointerout', e => { if (!e.relatedTarget) hover = null; }, true);
  addEventListener('touchmove', e => { if (drag || resizing) e.preventDefault(); }, { passive: false, capture: true });
  let noClick = 0;
  addEventListener('click', e => {
    if (clean || e.target === host) { if (e.target.closest && e.target.closest('a')) e.preventDefault(); return; }
    const free = e.target.closest('label,summary,input[type=checkbox],input[type=radio]');
    if (!free || e.target.closest('a,button') || Date.now() - noClick < 300 || edit) e.preventDefault();
    if (edit) return; e.stopPropagation();
  }, true);
  addEventListener('dblclick', e => { if (clean || edit || e.target === host) return; const t = pick(e.target); if (editable(t)) startEdit(t, e.clientX, e.clientY); }, true);
  addEventListener('mousedown', e => { if (e.target !== host && !(edit && edit.el.contains(e.target)) && !clean) { e.preventDefault(); focus(); } }, true);
  for (const k of ['dragstart', 'submit', 'auxclick']) addEventListener(k, e => e.preventDefault(), true);
  addEventListener('contextmenu', e => {
    if (edit && edit.el.contains(e.target)) return; // при правке текста — меню браузера: вставить, копировать, орфография
    e.preventDefault(); if (clean || drag || e.pointerType === 'touch' || down && down.touch) return; // касания: своё меню открывает долгое нажатие
    const t = e.target === host ? sel : pick(e.target); if (!t) return; if (!(sel && sel.contains(t) && sel !== D.body)) select(t);
    post('ctx', { id: idOf(sel), x: e.clientX, y: e.clientY });
  }, true);
  addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); post('zoom', { d: e.deltaY < 0 ? 1 : -1 }); } }, { passive: false });

  /* ---------- Размер и поля ---------- */
  function handle(h, kind) {
    h.addEventListener('pointerdown', e => {
      if (e.button > 0 || !sel) return; e.preventDefault(); e.stopPropagation(); post('down');
      try { h.setPointerCapture(e.pointerId); } catch (x) { }
      const el = sel, r = el.getBoundingClientRect(), cs = getComputedStyle(el), sx = e.clientX, sy = e.clientY, old = el.getAttribute('style'), props = {};
      const box = cs.boxSizing === 'border-box', ex = box ? 0 : ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((s, k) => s + (parseFloat(cs[k]) || 0), 0), ey = box ? 0 : ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((s, k) => s + (parseFloat(cs[k]) || 0), 0);
      const pcs = getComputedStyle(el.parentElement), pw = el.parentElement.clientWidth - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight), mid = cs.marginLeft === cs.marginRight && Math.abs((r.left - el.parentElement.getBoundingClientRect().left) - (el.parentElement.getBoundingClientRect().right - r.right)) < 2 && r.width < pw - 2 ? 2 : 1;
      const side = { t: 'top', r: 'right', b: 'bottom', l: 'left' }[kind[1]], p0 = side ? parseFloat(cs['padding' + side[0].toUpperCase() + side.slice(1)]) || 0 : 0;
      const pic = /^(img|svg|video)$/.test(tagOf(el));
      resizing = 1; h.classList.add('on'); chip.style.display = 'block';
      const move = m => {
        const dx = m.clientX - sx, dy = m.clientY - sy, z = 1 / zoom; let txt = '';
        const set = (k, v) => { props[k] = v; el.style.setProperty(k, v, 'important'); };
        if (side) {
          let v = Math.max(0, Math.round(p0 + ({ top: dy, bottom: -dy, left: dx, right: -dx })[side])); if (!m.altKey) v = Math.round(v / 4) * 4;
          for (const s of m.shiftKey ? (/top|bottom/.test(side) ? ['top', 'bottom'] : ['left', 'right']) : [side]) set('padding-' + s, v + 'px'); txt = 'Отступ ' + v;
        } else {
          if (/e/.test(kind)) { let w = Math.max(8, Math.round(r.width + dx * mid)); const full = pw > 0 && Math.abs(w - pw) < 8 / zoom, half = pw > 0 && [25, 33.333, 50, 66.666, 75].find(q => Math.abs(w - pw * q / 100) < 5 / zoom); set('width', full ? '100%' : half ? half + '%' : Math.round(w - ex) + 'px'); if (w > 0 && parseFloat(cs.maxWidth) < w) set('max-width', '100%'); if (getComputedStyle(el.parentElement).display.includes('flex')) set('flex', '0 0 auto'); txt = full ? '100 %' : half ? Math.round(half) + ' %' : w + ''; }
          if (/s/.test(kind)) { if (pic && kind === 'se') set('height', 'auto'); else { const hh = Math.max(4, Math.round(r.height + dy)); set(pic || /^(input|textarea|hr|iframe)$/.test(tagOf(el)) ? 'height' : 'min-height', Math.round(hh - ey) + 'px'); txt += (txt ? ' × ' : '') + hh; } }
        }
        chip.textContent = txt; chip.style.transform = `translate(${Math.min(m.clientX + 14 * z, innerWidth - 90 * z)}px,${Math.min(m.clientY + 14 * z, innerHeight - 40 * z)}px) scale(${z})`;
      };
      const up = m => {
        h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); resizing = 0; h.classList.remove('on'); off(chip); last = '';
        if (m.type === 'pointercancel' || !Object.keys(props).length) { if (old == null) el.removeAttribute('style'); else el.setAttribute('style', old); return; }
        post('style', { id: idOf(el), props, ver });
      };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
  }
  handle(hs.e, 'e'); handle(hs.s, 's'); handle(hs.se, 'se'); pads.forEach((p, i) => handle(p, 'p' + 'trbl'[i]));

  /* ---------- Клавиши и буфер ---------- */
  function combo(e) {
    let k = e.code || e.key; if (/^Key[A-Z]$/.test(k)) k = k.slice(3); else if (k === 'NumpadEnter') k = 'Enter';
    return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k;
  }
  addEventListener('keydown', e => {
    const c = combo(e);
    if (e.isComposing) return;
    if (edit) {
      if (c === 'Escape') { e.preventDefault(); finish(); return; }
      if (c === 'Enter' || c === 'Shift+Enter') { e.preventDefault(); D.execCommand('insertLineBreak'); return; }
      if (c === 'Ctrl+Enter' || c === 'Tab') { e.preventDefault(); finish(); return; }
      if (c === 'Ctrl+K') { e.preventDefault(); askLink(); return; }
      if (c === 'Space' && edit.el.closest('button,summary,label')) { e.preventDefault(); D.execCommand('insertText', false, ' '); return; }
      if (/^Ctrl\+([BIUZYXCVA]|Shift\+Z)$/.test(c) || !/^Ctrl|^Alt\+|^F\d/.test(c)) return;
      if (cfg.keys.includes(c)) { e.preventDefault(); finish(); post('key', { combo: c }); }
      return;
    }
    if (drag) { if (c === 'Escape') { e.preventDefault(); dragEnd(false); } return; }
    if (/^Ctrl\+[CXV]$/.test(c)) return;
    if (c === 'Enter' || c === 'F2') { e.preventDefault(); if (sel && startEdit(sel, null, null, true)) return; }
    if (cfg.keys.includes(c) || cfg.own.includes(c)) { e.preventDefault(); post('key', { combo: c }); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && e.key !== ' ' && sel && editable(sel) && /^(p|h[1-6]|a|button|li|td|th|b|span|label)$/.test(tagOf(sel)) && !sel.textContent.trim()) startEdit(sel, null, null, true);
    else if (/^(Space|PageUp|PageDown|Home|End)$/.test(c)) return;
  }, true);
  addEventListener('keyup', e => { if (edit && e.code === 'Space' && edit.el.closest('button,summary')) e.preventDefault(); }, true);
  addEventListener('input', () => { last = ''; }, true);
  const clip = (e, cut) => { if (edit || !sel || sel === D.body) return; e.preventDefault(); if (cfg.src && cfg.src.id === idOf(sel)) e.clipboardData.setData('text/plain', cfg.src.html); post(cut ? 'cut' : 'copy', { id: idOf(sel) }); };
  addEventListener('copy', e => clip(e, false), true); addEventListener('cut', e => clip(e, true), true);
  addEventListener('paste', e => {
    e.preventDefault(); const cd = e.clipboardData, text = cd.getData('text/plain');
    if (edit) { D.execCommand('insertText', false, text.replace(/\s*\n\s*/g, ' ')); return; }
    const f = [...cd.files].find(x => /^image\//.test(x.type));
    if (f) { const r = new FileReader(); r.onload = () => post('paste', { image: r.result, name: f.name }); r.readAsDataURL(f); } else post('paste', { text });
  }, true);
  addEventListener('blur', () => { if (edit && !edit.hold) finish(); hover = null; });
  let sT = 0; addEventListener('scroll', () => { last = ''; clearTimeout(sT); sT = setTimeout(() => post('scroll', { x: scrollX, y: scrollY }), 150); }, { passive: true });
  new ResizeObserver(() => { last = ''; }).observe(root);

  /* ---------- Команды от приложения ---------- */
  addEventListener('message', e => {
    const m = e.data; if (e.source !== parent || !m || m.__codepad !== T) return;
    if (m.type === 'html') { if (edit && !m.fresh) queued = m; else { finish(); if (drag) dragEnd(false); setHtml(m); } }
    else if (m.type === 'select') { const t = m.id < 0 ? null : byId(m.id); if (t !== sel) select(t); if (t && m.reveal) { const r = t.getBoundingClientRect(); if (r.bottom < 40 || r.top > innerHeight - 40) t.scrollIntoView({ block: r.height > innerHeight ? 'start' : 'center', behavior: 'smooth' }); } }
    else if (m.type === 'hover') { hover = m.id < 0 ? null : byId(m.id); }
    else if (m.type === 'src') cfg.src = m;
    else if (m.type === 'zoom') { zoom = m.z; last = ''; }
    else if (m.type === 'live') { live.textContent = m.css; last = ''; clearTimeout(live._t); live._t = setTimeout(report, 60); }
    else if (m.type === 'clean') { clean = m.on; last = ''; }
    else if (m.type === 'edit') { const t = byId(m.id); if (t) { select(t); focus(); startEdit(t, null, null, m.all); } }
    else if (m.type === 'link') { if (!edit) return; edit.hold = false; edit.el.focus({ preventScroll: true }); const s = getSelection(); if (savedRange) { s.removeAllRanges(); s.addRange(savedRange); } if (m.href === '') fmt('unlink'); else if (m.href != null) { if (s.isCollapsed) D.execCommand('insertHTML', false, Object.assign(D.createElement('a'), { textContent: m.href }).outerHTML.replace('<a', '<a href="' + m.href.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"')); else fmt('createLink', m.href); } }
    else if (m.type === 'dragStart') dragStart({ el: null, tag: m.tag, tags: m.tags, section: m.section });
    else if (m.type === 'dragMove') dragMove(m.x, m.y);
    else if (m.type === 'dragEnd') dragEnd(m.ok);
    else if (m.type === 'finish') { finish(); post('finished', { n: m.n }); }
    else if (m.type === 'focus') focus();
    else if (m.type === 'scrollTo') scrollTo(m.x, m.y);
  });
  (function loop() { layout(); requestAnimationFrame(loop); })();
  post('ready');
}
