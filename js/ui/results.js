/* ============================================================
   «Найти всё»: список совпадений под текстом, как окно результатов
   Notepad++. Ищет в текущем файле или во всех открытых, обновляется
   при правке. Поиск по папке проекта — ui/search.js.
   ============================================================ */
const found = { on: false, q: '', case: false, word: false, re: false, all: false, token: 0 };

/** Что искать: выделенное, слово под курсором или последний поиск редактора */
function foundGuess() {
  const s = editor.getSelection(), m = editor.getModel();
  if (m && s && !s.isEmpty() && s.startLineNumber === s.endLineNumber) return { q: m.getValueInRange(s) };
  const c = editor.getContribution && editor.getContribution('editor.contrib.findController'), st = c && c.getState && c.getState();
  if (st && st.isRevealed && typeof st.searchString === 'string' && st.searchString) return { q: st.searchString, re: !!st.isRegex, case: !!st.matchCase, word: !!st.wholeWord };
  const w = m && m.getWordAtPosition(editor.getPosition());
  return { q: w ? w.word : found.q };
}
function foundShow(all) {
  if (!state.active) return;
  if (!VIEW_WITH_EDITOR.has(state.active.viewMode)) setViewMode('editor');
  Object.assign(found, { re: false, case: false, word: false }, foundGuess(), { on: true, all: !!all });
  foundRender(); const i = $('#foundQ'); if (i) { i.focus(); i.select(); }
}
function foundHide() { found.on = false; const p = $('#foundPane'); if (p) p.remove(); if (editor) { editor.layout(); editor.focus(); } }
function foundRender() {
  let p = $('#foundPane');
  if (!p) {
    p = el('section', { id: 'foundPane', 'aria-label': 'Найденное' }); $('#work').after(p);
    p.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); foundHide(); } });
  }
  p.innerHTML = '';
  const q = el('input', { class: 'cp-input', id: 'foundQ', type: 'text', placeholder: 'Что найти', spellcheck: 'false', value: found.q });
  q.addEventListener('input', () => { found.q = q.value; foundSoon(); });
  q.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); const h = p.querySelector('.fif-hit'); if (h) e.key === 'Enter' ? h.click() : h.focus(); } });
  const tog = (k, text, title) => el('button', { class: 'cp-toggle' + (found[k] ? ' on' : ''), type: 'button', title, text, 'aria-pressed': String(found[k]), onclick: e => { found[k] = !found[k]; e.currentTarget.classList.toggle('on', found[k]); e.currentTarget.setAttribute('aria-pressed', String(found[k])); foundRun(); } });
  const scope = el('select', { class: 'cp-input', 'aria-label': 'Где искать' }, el('option', { value: '', text: 'В этом файле', selected: !found.all || null }), el('option', { value: '1', text: 'Во всех открытых', selected: found.all || null }));
  scope.addEventListener('change', () => { found.all = !!scope.value; foundRun(); });
  p.append(el('div', { class: 'found-bar' }, q, tog('case', 'Aa', 'Учитывать регистр'), tog('word', 'ab|', 'Слово целиком'), tog('re', '.*', 'Регулярное выражение'), scope, el('span', { class: 'found-n', id: 'foundN', 'aria-live': 'polite' }), el('div', { class: 'flex1' }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Скопировать найденные строки', html: icon('copy'), onclick: foundCopy }),
    el('button', { class: 'icon-btn', type: 'button', title: 'Закрыть (Esc)', html: icon('x'), onclick: foundHide })), el('div', { class: 'found-list', id: 'foundList' }));
  foundRun(); editor.layout();
}
function foundHits() {
  const re = buildSearchRegex(found.q, { matchCase: found.case, word: found.word, regex: found.re }), out = [];
  for (const t of found.all ? state.tabs : [state.active]) { const hits = t ? searchText(t.model.getValue(), re, 5000) : []; if (hits.length) out.push({ t, hits }); }
  return out;
}
function foundRun() {
  const list = $('#foundList'), n = $('#foundN'); if (!found.on || !list) return;
  const top = list.scrollTop; list.innerHTML = '';
  if (!found.q) { n.textContent = ''; return; }
  let res; try { res = foundHits(); } catch (e) { n.textContent = 'Ошибка в выражении: ' + e.message; return; }
  const total = res.reduce((a, x) => a + x.hits.length, 0); let left = 2000;
  n.textContent = total ? `${total} ${plural(total, 'совпадение', 'совпадения', 'совпадений')}${found.all ? ` в ${res.length} ${plural(res.length, 'файле', 'файлах', 'файлах')}` : ''}${total > left ? ', показано ' + left : ''}` : 'Не найдено';
  for (const x of res) { if (left <= 0) break; list.append(fifGroup({ name: x.t.name, path: x.t.path || x.t.name }, x.hits.slice(0, left), x.t)); left -= x.hits.length; }
  list.scrollTop = top;
}
const foundSoon = debounce(foundRun, 250);
async function foundCopy() {
  let res; try { res = found.q ? foundHits() : []; } catch { return; }
  const lines = res.flatMap(x => [...new Map(x.hits.map(h => [h.line, h.text])).values()]);
  if (lines.length) { await copyText(lines.join('\r\n')); toast(`Скопировано строк: ${lines.length}`, 'ok', 1500); }
}
cmd('findAllHere', 'Найти всё в файле — списком', () => foundShow(false), { needsTab: true });
cmd('findAllOpen', 'Найти всё в открытых файлах', () => foundShow(true), { needsTab: true });
