/* ============================================================
   Установка как приложение (PWA) на компьютер и телефон:
   service worker (работа без сети), кнопка «Установить»,
   открытие файлов через «Открыть с помощью» установленного
   приложения, ярлыки «Новый SQL / Markdown», узкий экран.
   ============================================================ */
const pwa = { prompt: null, installed: false };

/** Приложение запущено как установленное (отдельное окно, а не вкладка) */
function pwaStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
}
function pwaIsIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function pwaNarrow(px) { return !!(window.matchMedia && window.matchMedia(`(max-width: ${px}px)`).matches); }

function pwaInit() {
  pwa.installed = pwaStandalone();
  document.body.classList.toggle('standalone', pwa.installed);
  // работа без сети — только с http(s); у однофайловой версии с диска (file://) её нет
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').then(pwaWatchUpdate).catch(e => console.warn('service worker:', e && e.message));
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    pwa.prompt = e;
    pwaRenderButton();
  });
  window.addEventListener('appinstalled', () => {
    pwa.prompt = null; pwa.installed = true;
    pwaRenderButton();
    toast('CodePad установлен как приложение', 'ok', 2500);
  });
  const map = { sql: 'newSql', md: 'newMd', json: 'newJson', html: 'newHtml', vba: 'newVba' }, q = new URLSearchParams(location.search).get('new');
  pwa.ready = new Promise(r => { pwa.go = r; }); if (q && map[q]) pwa.startNew = q;
  // «Открыть с помощью → CodePad» у установленного приложения (Chrome, Edge)
  if ('launchQueue' in window && window.launchQueue) {
    window.launchQueue.setConsumer(async params => {
      await pwa.ready; // сначала прошлый сеанс: иначе он откроется поверх файла
      const n = params.targetURL && new URL(params.targetURL).searchParams.get('new');
      if (n && map[n]) { if (pwa.startNew === n) pwa.startNew = null; else runCmd(map[n]); }
      for (const h of params.files || []) { if (h.kind === 'file') await openFileHandle(h); }
    });
  }
  // ярлыки значка: ./?new=sql, ./?new=md
  if (q && map[q]) pwa.ready.then(() => { runCmd(map[q]); history.replaceState(null, '', location.pathname); });
  pwaMobileLayout();
  // на телефоне касание редактора убирает выехавшие панели
  $('#center').addEventListener('pointerdown', () => {
    if ($('#tourCard')) return; // в обучении панели закрывает сам урок
    let changed = false;
    if (pwaNarrow(640) && settings.sidebar) { settings.sidebar = false; changed = true; }
    if (pwaNarrow(900) && settings.rightPanel) { settings.rightPanel = false; changed = true; }
    if (changed) { saveSettings(); applyLayout(); }
  }, true);
  pwaRenderButton();
}

/** Новая версия скачана и ждёт: предлагаем перезагрузить. Если открыта уже она — включаем молча */
function pwaWatchUpdate(reg) {
  const ready = async w => {
    const ver = await new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = e => r(e.data); w.postMessage('version', [ch.port2]); setTimeout(() => r(null), 2000); });
    if (ver === APP_VERSION) { w.postMessage('skip'); return; }
    const card = el('div', { class: 'tour-offer', role: 'status' }, el('b', { text: 'Доступна новая версия CodePad' + (ver ? ' ' + ver : '') }), el('span', { text: 'Открытые файлы и черновики сохранятся.' }),
      el('div', { class: 'tour-row' }, el('button', { class: 'btn btn-sm', type: 'button', text: 'Позже', onclick: () => card.remove() }),
        el('button', { class: 'btn btn-sm btn-primary', type: 'button', text: 'Обновить', onclick: async () => {
          for (const t of state.tabs) if (isDirty(t)) await saveDraft(t);
          if (w.state === 'activated' || w.state === 'redundant') { location.reload(); return; } // обновили из другого окна
          navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
          w.postMessage('skip');
        } })));
    document.body.append(card);
  };
  if (reg.waiting && navigator.serviceWorker.controller) ready(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w); });
  });
  // приложение могут не закрывать неделями — проверяем обновление при возврате в окно
  let at = Date.now();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - at > 3600e3) { at = Date.now(); reg.update().catch(() => { }); } });
}

/** Узкий экран (телефон): панели проекта и структуры выезжают поверх редактора и при запуске скрыты */
function pwaMobileLayout() {
  if (pwaNarrow(900) && settings.rightPanel) settings.rightPanel = false;
  if (pwaNarrow(640) && settings.sidebar) settings.sidebar = false;
}
/** После выбора файла в выезжающей панели на телефоне — убрать панель */
function pwaAfterOpen() {
  if (pwaNarrow(640) && settings.sidebar) { settings.sidebar = false; saveSettings(); applyLayout(); }
}

/** Кнопка «Установить» справа на панели инструментов — видна, когда браузер готов установить */
function pwaRenderButton() {
  const b = $('#btnInstall');
  if (b) b.hidden = pwa.installed || !pwa.prompt;
}

async function pwaInstall() {
  if (pwa.installed) { toast('CodePad уже открыт как установленное приложение', 'info', 2500); return; }
  if (pwa.prompt) {
    const p = pwa.prompt;
    pwa.prompt = null;
    p.prompt();
    const r = await p.userChoice.catch(() => null);
    if (r && r.outcome === 'accepted') pwa.installed = true;
    pwaRenderButton();
    return;
  }
  pwaInstallHelp();
}

/** Подсказка, когда браузер не показывает своё окно установки (Safari на iPhone, Firefox, файл с диска) */
function pwaInstallHelp() {
  const steps = [];
  if (location.protocol === 'file:') steps.push('Установка работает с сайта, а не с файла на диске. Откройте ' + REPO_URL.replace('github.com/kutya001/CodePad', 'kutya001.github.io/CodePad/') + ' и нажмите «Установить» ещё раз.');
  else if (pwaIsIOS()) steps.push('Откройте страницу в Safari.', 'Нажмите «Поделиться» (квадрат со стрелкой вверх).', 'Выберите «На экран «Домой»» и нажмите «Добавить».');
  else if (/Android/i.test(navigator.userAgent)) steps.push('Откройте меню браузера (три точки справа вверху).', 'Выберите «Установить приложение» или «Добавить на главный экран».');
  else steps.push('Chrome или Edge: значок установки в адресной строке справа (монитор со стрелкой) или меню ⋮ → «Установить CodePad…».', 'Firefox на компьютере не устанавливает сайты как приложения — откройте CodePad в Chrome или Edge.');
  openModal({
    width: 480,
    title: 'Установить CodePad как приложение',
    body: el('div', { class: 'modal-text' },
      el('p', { text: 'Установленный CodePad открывается в своём окне без адресной строки, со значком на рабочем столе или главном экране телефона, и работает без интернета после первого запуска.' }),
      el('ol', null, ...steps.map(s => el('li', { text: s })))),
    buttons: [{ label: 'Понятно', primary: true, value: true }],
  });
}
