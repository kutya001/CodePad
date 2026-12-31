/* ============================================================
   Общее состояние приложения: настройки, открытый проект, вкладки, редактор.
   Единственное место, где объявляются settings, state и editor —
   остальные модули только читают и меняют их поля.
   ============================================================ */
const DEFAULT_SETTINGS = {
  theme: 'classic', fontSize: 14, fontFamily: "Consolas, 'Cascadia Code', 'JetBrains Mono', 'Courier New', monospace",
  wordWrap: false, minimap: false, whitespace: false, stickyScroll: false, tabSize: 4, insertSpaces: true,
  autosave: 'off', sqlKeywordCase: 'upper', sqlIndent: '4', sqlCommas: 'trailing', sqlLogical: 'before',
  jsonIndent: '2', mdMode: 'live', webMode: 'editor', webAutoRefresh: true, emmet: true,
  vbaEncoding: 'windows-1251', defaultEol: 'LF',
  // простой вид: только меню, кнопки и редактор — панели открываются по желанию
  toolbar: true, typeBar: false, statusbar: true, nppKeys: true, closeBlocks: true, autoCase: false, lineNumbers: true, splitDir: 'row', splitRatio: 0.5,
  sidebar: false, rightPanel: false, rightTab: 'outline', sidebarW: 260, rightW: 320, mdSplit: 0.5, treeFilter: 'all', consoleH: 180,
  syntaxDark: 'cp-dark', syntaxLight: 'cp-light', syntaxClassic: 'npp', syntaxCustom: {}, syntaxThemes: [], lineHeight: 0, fontLigatures: false, bracketColors: true,
  history: true, ruler: 0, keys: {},
};
/** Номер раскладки настроек: растёт, когда меняются исходные значения, которые надо применить и у прежних пользователей */
const SETTINGS_VER = 3;
/** Перенос сохранённых настроек на новую версию. 3 — простой вид, как в Notepad++: панели скрыты, светлая классическая тема */
function settingsMigrate(saved) {
  if (!saved || typeof saved !== 'object') return { ver: SETTINGS_VER };
  const s = Object.assign({}, saved);
  if ((s.ver || 0) < 3 && Object.keys(saved).length) {
    s.sidebar = false; s.rightPanel = false; s.minimap = false; s.stickyScroll = false; s.typeBar = false;
    if (s.theme === 'dark' || !s.theme) s.theme = 'classic'; // «тёмная» была исходной; выбранная пользователем светлая остаётся
    if (s.mdMode === 'split' || !s.mdMode) s.mdMode = 'live';
    if (s.webMode === 'split' || !s.webMode) s.webMode = 'editor';
    s.migratedFrom = saved.ver || 2;
  }
  s.ver = SETTINGS_VER;
  return s;
}
let settings = Object.assign({}, DEFAULT_SETTINGS, settingsMigrate(LS.get('settings', null)));
function saveSettings() { LS.set('settings', settings); }

const state = { project: null, tabs: [], active: null, fileIndex: null, sqlNames: null, sqlNamesVer: 0, webPage: null, closed: [], looseWait: null };
let editor = null;
