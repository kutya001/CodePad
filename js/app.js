/* ============================================================
   Запуск приложения: загрузка Monaco, сборка интерфейса,
   восстановление сессии
   ============================================================ */
function fatal(title, text) {
  const b = $('#boot');
  if (!b) return;
  b.classList.remove('hide');
  b.innerHTML = '';
  b.append(el('div', { class: 'boot-box' },
    el('div', { html: logoSvg(48) }),
    el('h2', { text: title }),
    el('p', { class: 'boot-err', text }),
    el('p', null, el('button', { class: 'btn btn-primary', type: 'button', text: 'Перезагрузить', onclick: () => location.reload() }))));
}

async function init() {
  try {
    buildMenubar();
    buildMainToolbar();
    statusMenus();
    setupSidebar();
    setupRightPanel();
    setupSplitters();
    initWebPreview();
    mdLiveInit();
    designInit();
    setupDnD();
    mobileInit(); mobLongPress();
    editorContextInit();
    vbaClipInit(); // раньше onGlobalKey: команда должна знать раскладку нажатой клавиши
    window.addEventListener('keydown', onGlobalKey, true);
    pwaInit();
    createEditor();
    nppInit();
    await dbLoadAll();
    applyTheme(settings.theme);
    syntaxInit();
    applyLayout();
    applyEditorOptions();
    renderTree(); renderTabs(); renderToolbar(); updateStatus(); updateTitle(); renderRightPanel();
    aiRenderTop();
    gitRender();
    await restoreUntitled();
    if (!state.tabs.length) openBlank(); // сразу чистый лист — можно печатать
    await autoReopenProject();
    await restoreLoose();
    pwa.go();
  } catch (e) {
    console.error(e);
    fatal('Не удалось запустить CodePad', e && e.stack ? e.message : String(e));
    return;
  }
  const boot = $('#boot');
  boot.classList.add('hide');
  setTimeout(() => boot.remove(), 400);
  tourOffer();
  // внешние изменения файлов — при возврате в окно
  const ext = debounce(() => { checkAllExternal(); adnWatch(); }, 300);
  window.addEventListener('focus', ext);
  document.addEventListener('visibilitychange', () => { if (document.hidden) draftsFlush(); else ext(); });
  window.addEventListener('pagehide', draftsFlush);
  window.addEventListener('beforeunload', e => {
    draftsFlush();
    if (state.tabs.some(t => isDirty(t) && t.handle && !t.handle.isVirtual)) { e.preventDefault(); e.returnValue = ''; }
  });
}

// Monaco иногда отменяет фоновые задачи — это не ошибка
window.addEventListener('unhandledrejection', e => {
  const r = e.reason;
  if (r && (r.name === 'Canceled' || r.message === 'Canceled')) e.preventDefault();
});

function bootMonaco() {
  if (typeof require === 'undefined' || !require.config) {
    fatal('Не загрузился редактор', 'Не удалось загрузить Monaco Editor с ' + CDN + '. Проверьте подключение к интернету или откройте версию из репозитория (папка с index.html) в Chrome или Edge.');
    return;
  }
  window.MonacoEnvironment = {
    getWorkerUrl() {
      const src = `self.MonacoEnvironment = { baseUrl: '${MONACO_BASE}' }; importScripts('${MONACO_BASE}vs/base/worker/workerMain.js');`;
      return URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    }
  };
  require.config({ paths: { vs: MONACO_BASE + 'vs' }, 'vs/nls': { availableLanguages: { '*': 'ru' } } });
  require(['vs/editor/editor.main'], () => init(), err => {
    console.error(err);
    fatal('Не загрузился редактор', 'Не удалось загрузить Monaco Editor (' + (err && err.message || err) + '). Проверьте подключение к интернету.');
  });
}

window.CodePad = { init, fatal, version: APP_VERSION };
bootMonaco();
