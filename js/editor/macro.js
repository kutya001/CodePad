/* ============================================================
   Макросы: запись действий в редакторе и повтор (как в Notepad++).
   Записываются команды Monaco (набор текста, движение курсора,
   удаление…) и команды CodePad.
   ============================================================ */
const macro = { rec: false, steps: [], last: [], playing: false, depth: 0, buf: null };
const MACRO_SKIP = /^(macro|palette|settings|save|open|close|ai|gh|db|tour|tab|next|prev)/;

function macroInit() {
  macro.last = LS.get('macroLast', []);
  // события «команда выполнится» у автономного Monaco нет — заворачиваем сам запуск команд
  const cs = editor._commandService;
  if (!cs || typeof cs.executeCommand !== 'function') return;
  const run = cs.executeCommand.bind(cs);
  cs.executeCommand = (id, ...args) => {
    macroStep(id, args[0]);
    macro.depth++;
    try { return run(id, ...args); } finally { macro.depth--; }
  };
  // вставка идёт мимо команд; текст запоминаем на случай, если при повторе буфер не прочитать
  editor.onDidPaste(e => {
    if (!macro.rec || macro.playing) return;
    const prev = macro.steps[macro.steps.length - 1];
    if (prev && prev.cmd === 'paste') macro.steps.pop();
    macro.steps.push({ paste: editor.getModel().getValueInRange(e.range) });
  });
}
/** Буфер обмена внутри повтора: вырезанное в макросе вставляется сразу, без обращений к системному буферу */
function macroClip(cut) {
  const m = editor.getModel(), edits = [], parts = [];
  for (const s of editor.getSelections()) {
    const r = s.isEmpty() ? new monaco.Range(s.startLineNumber, 1, Math.min(s.startLineNumber + 1, m.getLineCount()), s.startLineNumber < m.getLineCount() ? 1 : m.getLineMaxColumn(s.startLineNumber)) : s;
    parts.push(m.getValueInRange(r)); edits.push({ range: r, text: '' });
  }
  macro.buf = parts.join('\n');
  if (cut) editor.executeEdits('macro', edits);
}
function macroStep(id, a) {
  if (!macro.rec || macro.playing || macro.depth || !editor.hasTextFocus()) return;
  if (/clipboardPaste/.test(id)) return; // запишет onDidPaste
  if (/^(cp\.|_|vscode|setContext)/.test(id) || id.includes(':cp.') || /suggest|showHover/i.test(id)) return;
  let args = null;
  try { if (a != null) args = JSON.parse(JSON.stringify(a)); } catch { return; }
  const prev = macro.steps[macro.steps.length - 1];
  if (id === 'type' && prev && prev.id === 'type' && args && args.text !== '\n' && prev.args.text !== '\n') { prev.args.text += args.text; return; }
  macro.steps.push({ id, args });
}
/** Вызывается из runCmd: команда CodePad — один шаг записи, её внутренние действия не пишем */
function macroOnCmd(id) { if (macro.rec && !macro.playing && !macro.depth && !MACRO_SKIP.test(id)) macro.steps.push({ cmd: id }); }
function macroToggle() {
  if (!macro.rec) {
    macro.rec = true; macro.steps = [];
    toast('Идёт запись макроса. Ещё раз «Запись» — закончить', 'info', 2600);
    if (VIEW_WITH_EDITOR.has(state.active.viewMode)) editor.focus();
  } else {
    macro.rec = false;
    if (macro.steps.length) { macro.last = macro.steps; LS.set('macroLast', macro.last); toast(`Макрос записан: действий ${macro.last.length}. Повторить — ${keyLabel('macroPlay')}`, 'ok', 3000); }
    else toast('Ничего не записано', 'info', 1600);
  }
  document.body.classList.toggle('recording', macro.rec);
  renderToolbarState();
}
async function macroPlay(steps, times = 1, toEnd = false) {
  if (macro.rec) { toast('Сначала остановите запись', 'warn', 1600); return; }
  if (!steps || !steps.length) { toast('Макрос ещё не записан', 'info', 1800); return; }
  if (macro.playing) return;
  const m = editor.getModel(), cs = editor._commandService;
  macro.playing = true; macro.buf = null;
  if (steps.some(s => s.paste != null || s.cmd === 'paste') && navigator.clipboard && navigator.clipboard.readText) { try { macro.buf = await navigator.clipboard.readText(); } catch { /* нет разрешения — вставим записанный текст */ } }
  editor.focus();
  editor.pushUndoStop();
  try {
    const limit = toEnd ? 20000 : times;
    for (let i = 0; i < limit; i++) {
      const line = editor.getPosition().lineNumber, left = m.getLineCount() - line, ver = m.getVersionId();
      for (const s of steps) {
        if (editor.getModel() !== m) return;
        if (s.paste != null || s.cmd === 'paste') editor.executeEdits('macro', editor.getSelections().map(range => ({ range, text: macro.buf != null ? macro.buf : s.paste || '', forceMoveMarkers: true })));
        else if (s.cmd === 'cut' || s.cmd === 'copy' || /clipboard(Cut|Copy)/.test(s.id || '') || s.id === 'cut' || s.id === 'copy') macroClip(s.cmd === 'cut' || /cut/i.test(s.id || ''));
        else if (s.cmd) await runCmd(s.cmd); else if (s.id === 'type') editor.trigger('keyboard', 'type', s.args); else await cs.executeCommand(s.id, s.args == null ? undefined : s.args);
      }
      if (toEnd) {
        const now = m.getLineCount() - editor.getPosition().lineNumber;
        if (now >= left || (now === 0 && left === 0) || (ver === m.getVersionId() && now === left)) break; // курсор больше не продвигается к концу
      }
      if (i % 200 === 199) await sleep(0);
    }
  } catch (e) { console.warn(e); toast('Макрос остановлен: ' + (e.message || e), 'warn', 3000); }
  finally { macro.playing = false; editor.pushUndoStop(); }
}
async function macroPlayMany() {
  const n = el('input', { class: 'cp-input', type: 'number', min: 1, max: 20000, value: 10, style: { width: '100px' } });
  const r = await openModal({
    title: 'Повторить макрос', width: 380,
    body: el('div', null, el('label', { class: 'field-label', text: 'Сколько раз' }), n),
    buttons: [{ label: 'До конца файла', value: 'end' }, { spacer: true }, { label: 'Отмена', value: null }, { label: 'Повторить', primary: true, onClick: () => clamp(+n.value || 1, 1, 20000) }],
  });
  if (r === 'end') macroPlay(macro.last, 1, true); else if (r) macroPlay(macro.last, r);
}
async function macroSave() {
  if (!macro.last.length) { toast('Сначала запишите макрос', 'info', 1800); return; }
  const name = await promptDialog('Сохранить макрос', 'Название:', 'Мой макрос');
  if (!name) return;
  const list = LS.get('macros', []).filter(x => x.name !== name);
  list.push({ name, steps: macro.last });
  LS.set('macros', list);
  toast(`Макрос «${name}» сохранён — он в меню «Макрос»`, 'ok', 2200);
}
function macroMenu() {
  const list = LS.get('macros', []);
  return [
    mi('macroRec', { icon: 'record', label: macro.rec ? 'Остановить запись' : 'Начать запись', checked: macro.rec }),
    mi('macroPlay', { icon: 'play', disabled: !state.active || !macro.last.length }),
    mi('macroPlayMany', { disabled: !state.active || !macro.last.length }),
    mi('macroSave', { icon: 'save', disabled: !macro.last.length }),
    list.length ? { sep: true } : null,
    ...list.map(x => ({ label: x.name, icon: 'play', disabled: !state.active, run: () => macroPlay(x.steps) })),
    list.length ? { sep: true } : null,
    list.length ? { label: 'Удалить сохранённый', icon: 'trash', sub: () => list.map(x => ({ label: x.name, run: () => { LS.set('macros', LS.get('macros', []).filter(y => y.name !== x.name)); toast('Макрос удалён', 'ok', 1200); } })) } : null,
  ];
}
