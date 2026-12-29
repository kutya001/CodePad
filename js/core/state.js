/* ============================================================
   Общее состояние приложения: настройки, открытый проект, вкладки, редактор.
   Единственное место, где объявляются settings, state и editor —
   остальные модули только читают и меняют их поля.
   ============================================================ */
const DEFAULT_SETTINGS = {
  theme: 'dark', fontSize: 14, fontFamily: "Consolas, 'Cascadia Code', 'JetBrains Mono', 'Courier New', monospace",
  wordWrap: false, minimap: true, whitespace: false, stickyScroll: true, tabSize: 4, insertSpaces: true,
  autosave: 'off', sqlKeywordCase: 'upper', sqlIndent: '4', sqlCommas: 'trailing', sqlLogical: 'before',
  jsonIndent: '2', mdMode: 'split', webMode: 'split', webAutoRefresh: true, emmet: true,
  vbaEncoding: 'windows-1251', defaultEol: 'LF',
  sidebar: true, rightPanel: true, rightTab: 'outline', sidebarW: 260, rightW: 320, mdSplit: 0.5, treeFilter: 'all', consoleH: 180,
  syntaxDark: 'cp-dark', syntaxLight: 'cp-light', syntaxClassic: 'npp', syntaxCustom: {}, syntaxThemes: [], lineHeight: 0, fontLigatures: false, bracketColors: true,
};
let settings = Object.assign({}, DEFAULT_SETTINGS, LS.get('settings', {}));
function saveSettings() { LS.set('settings', settings); }

const state = { project: null, tabs: [], active: null, fileIndex: null, untitledN: 1, sqlNames: null, sqlNamesVer: 0, webPage: null };
let editor = null;
