/* ============================================================
   Конструктор HTML: набор стилей для готовых блоков.
   Переменные темы, 12 тем (светлая и тёмная), куски CSS
   по компонентам. В страницу попадают только нужные куски.
   Без DOM — проверяется тестами.
   ============================================================ */

/* ---------- Значки для блоков и самого конструктора (контурные, 24×24) ---------- */
const DZ_ICONS = {
  'phone': '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
  'mail': '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-9 5.7a2 2 0 0 1-2 0L2 7"/>',
  'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  'calendar': '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  'calendar-check': '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>',
  'star': '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1Z"/>',
  'heart': '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  'user': '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  'wallet': '<path d="M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v3"/><path d="M3 6v12a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-3"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
  'cart': '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L22 7H5.1"/>',
  'truck': '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.7a1 1 0 0 0-.2-.6l-3.5-4.3a1 1 0 0 0-.8-.4H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  'scissors': '<circle cx="6" cy="6" r="3"/><path d="M8.1 8.1 12 12M20 4 8.1 15.9"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
  'car': '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9L18 10l-2.7-3.4a2 2 0 0 0-1.6-.6H7a2 2 0 0 0-1.8 1.1L3.6 10A2 2 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  'home': '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 22V12h6v10"/>',
  'bell': '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  'lock': '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  'chart': '<path d="M3 3v16a2 2 0 0 0 2 2h16M8 17v-5M13 17V8M18 17v-8"/>',
  'trending': '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  'briefcase': '<rect width="20" height="14" x="2" y="6" rx="2"/><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  'menu': '<path d="M4 6h16M4 12h16M4 18h16"/>',
  'card': '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/>',
  'filter': '<path d="M3 6h18M7 12h10M10 18h4"/>',
  'coffee': '<path d="M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM6 2v2M10 2v2M14 2v2"/>',
  'leaf': '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.4 5.1-6C9.5 14.5 12 13 13 12"/>',
  'tool': '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9Z"/>',
  'file-text': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7ZM14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
  'arrow-right': '<path d="M5 12h14M12 5l7 7-7 7"/>',
  'arrow-left': '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  // конструктор
  'dz-target': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',
  'dz-parent': '<path d="m14 9-5-5-5 5"/><path d="M9 4v11a4 4 0 0 0 4 4h7"/>',
  'dz-grip': '<circle cx="9" cy="5" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="9" cy="19" r="1.2"/><circle cx="15" cy="5" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="15" cy="19" r="1.2"/>',
  'dz-blocks': '<rect width="7" height="7" x="14" y="3" rx="1"/><path d="M10 21V8a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H3"/>',
  'dz-layers': '<path d="m12 2 9.2 4.6a.5.5 0 0 1 0 .9L12 12 2.8 7.5a.5.5 0 0 1 0-.9Z"/><path d="m2 12 10 5 10-5M2 17l10 5 10-5"/>',
  'dz-palette': '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.5-.7-.5-1.1a1.6 1.6 0 0 1 1.7-1.7h2A5.6 5.6 0 0 0 22 10.9C22 6 17.5 2 12 2Z"/>',
  'dz-brush': '<path d="m9.1 11.9 8-8a2.8 2.8 0 1 1 4 4l-8 8"/><path d="M7 15a3 3 0 0 0-3 3c0 1.3-2.5 1.5-2 2 1.1 1.1 2.5 2 4 2a4 4 0 0 0 4-4 3 3 0 0 0-3-3Z"/>',
  'dz-pipette': '<path d="m2 22 1-1h3l9-9M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3Z"/>',
  'dz-eye-off': '<path d="M9.9 4.2A10.7 10.7 0 0 1 12 4c7 0 10 8 10 8a13 13 0 0 1-1.7 2.7M6.6 6.6A13.5 13.5 0 0 0 2 12s3 8 10 8a9.7 9.7 0 0 0 5.4-1.6M2 2l20 20M14.1 14.1a3 3 0 1 1-4.2-4.2"/>',
  'dz-row': '<rect width="5" height="14" x="3" y="5" rx="1"/><rect width="5" height="14" x="10" y="5" rx="1"/><rect width="5" height="14" x="17" y="5" rx="1"/>',
  'dz-col': '<rect width="14" height="5" x="5" y="3" rx="1"/><rect width="14" height="5" x="5" y="10" rx="1"/><rect width="14" height="5" x="5" y="17" rx="1"/>',
  'dz-block': '<rect width="18" height="14" x="3" y="5" rx="2"/>',
  'dz-heading': '<path d="M6 4v16M18 4v16M6 12h12"/>',
  'dz-text': '<path d="M4 6h16M4 12h16M4 18h10"/>',
  'dz-al': '<path d="M3 5h18M3 10h11M3 15h18M3 20h11"/>', 'dz-ac': '<path d="M3 5h18M7 10h10M3 15h18M7 20h10"/>',
  'dz-ar': '<path d="M3 5h18M10 10h11M3 15h18M10 20h11"/>', 'dz-aj': '<path d="M3 5h18M3 10h18M3 15h18M3 20h18"/>',
  'dz-button': '<rect width="20" height="10" x="2" y="7" rx="4"/><path d="M8 12h8"/>',
  'dz-input': '<rect width="20" height="10" x="2" y="7" rx="2"/><path d="M6 10v4"/>',
  'dz-select': '<rect width="20" height="10" x="2" y="7" rx="2"/><path d="m14 11 2 2 2-2"/>',
  'dz-switch': '<rect width="20" height="12" x="2" y="6" rx="6"/><circle cx="16" cy="12" r="3"/>',
  'dz-badge': '<rect width="18" height="8" x="3" y="8" rx="4"/>',
  'dz-progress': '<rect width="20" height="6" x="2" y="9" rx="3"/><path d="M5 12h8"/>',
  'dz-tabs': '<path d="M3 9V5h6v4M9 9V5h6v4"/><rect width="18" height="11" x="3" y="9" rx="1"/>',
  'dz-accordion': '<rect width="18" height="5" x="3" y="3" rx="1"/><rect width="18" height="9" x="3" y="12" rx="1"/><path d="m15 5 1 1 1-1"/>',
  'dz-save': '<path d="M19 21 12 16l-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z"/>',
};
Object.assign(ICONS, DZ_ICONS);
/** {{имя}} в разметке блоков → контурный значок; {{!имя}} — залитый */
const dzIcons = html => html.replace(/\{\{(!?)([\w-]+)\}\}/g, (m, fill, n) => `<svg class="ui-ic" viewBox="0 0 24 24"${fill ? ' fill="currentColor"' : ''} aria-hidden="true">${ICONS[n] || ''}</svg>`);

/* ---------- Цвета ---------- */
function dzRgb(hex) {
  const m = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}
const dzHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const dzMix = (a, b, t) => { const x = dzRgb(a), y = dzRgb(b); return dzHex(x.map((v, i) => v + (y[i] - v) * t)); };
function dzLum(hex) { const c = dzRgb(hex).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
const dzContrast = (a, b) => { const x = dzLum(a), y = dzLum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** Цвет надписи на залитой кнопке */
const dzOnColor = hex => dzRgb(hex) ? (dzContrast(hex, '#ffffff') >= 3.6 ? '#ffffff' : dzMix(hex, '#000000', .82)) : '#ffffff';

/** Главный цвет для текста и ссылок: притягиваем к цвету текста, пока не станет читаемым */
function dzLinkColor(accent, surface, text) {
  let c = accent, k = 0;
  while (dzContrast(c, surface) < 4.5 && k++ < 12) c = dzMix(c, text, .15);
  return c;
}

/* ---------- Темы страницы ---------- */
const DZ_FONTS = [
  { name: 'Современный', css: "Inter, 'Segoe UI', system-ui, -apple-system, Roboto, sans-serif" },
  { name: 'Системный', css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { name: 'Округлый', css: "Nunito, 'SF Pro Rounded', ui-rounded, 'Segoe UI', 'Trebuchet MS', sans-serif" },
  { name: 'Строгий', css: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { name: 'Широкий', css: "Verdana, 'DejaVu Sans', Geneva, sans-serif" },
  { name: 'С засечками', css: "Georgia, 'PT Serif', 'Times New Roman', serif" },
  { name: 'Книжный', css: "'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif" },
  { name: 'Моноширинный', css: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace" },
];
const DZ_SHADOWS = [
  { name: 'Без тени', css: 'none' },
  { name: 'Лёгкая', css: '0 1px 2px rgb(15 23 42 / .06), 0 1px 3px rgb(15 23 42 / .08)' },
  { name: 'Мягкая', css: '0 2px 4px rgb(15 23 42 / .04), 0 8px 24px rgb(15 23 42 / .08)' },
  { name: 'Глубокая', css: '0 4px 8px rgb(15 23 42 / .06), 0 20px 48px rgb(15 23 42 / .16)' },
  { name: 'Парящая', css: '0 32px 64px -16px rgb(15 23 42 / .32)' },
  { name: 'Чёткая', css: '4px 4px 0 var(--border)' },
];
const DZ_THEMES = [
  { id: 'blue', name: 'Деловая', accent: '#2457d6', bg: '#f6f8fb', surface: '#ffffff', tint: '#eaf0fa', text: '#101b33', muted: '#56627a', border: '#dbe2ee', radius: '10px', shadow: 1, font: 0 },
  { id: 'paper', name: 'Бумага', accent: '#7d5f42', bg: '#f6f0e6', surface: '#fdfaf5', tint: '#efe5d5', text: '#443019', muted: '#7a6348', border: '#e0d1ba', radius: '12px', shadow: 1, font: 1 },
  { id: 'island', name: 'Остров', accent: '#18181b', bg: '#f1f1f3', surface: '#ffffff', tint: '#e8e8ec', text: '#18181b', muted: '#63636d', border: '#dededf', radius: '18px', shadow: 2, font: 0 },
  { id: 'powder', name: 'Пудра', accent: '#b8506a', bg: '#fcf8f9', surface: '#ffffff', tint: '#f8e9ed', text: '#41303a', muted: '#7e6871', border: '#f0dfe4', radius: '20px', shadow: 2, font: 2 },
  { id: 'sage', name: 'Шалфей', accent: '#3f7355', bg: '#f4f7f3', surface: '#ffffff', tint: '#e3ede4', text: '#22322a', muted: '#5b6e62', border: '#d8e3d9', radius: '14px', shadow: 1, font: 1 },
  { id: 'lavender', name: 'Лаванда', accent: '#6b4fb3', bg: '#f8f6fc', surface: '#ffffff', tint: '#ece6f8', text: '#2d2545', muted: '#695f82', border: '#e2dbf0', radius: '16px', shadow: 2, font: 2 },
  { id: 'ocean', name: 'Море', accent: '#0b7285', bg: '#f1f8f9', surface: '#ffffff', tint: '#dcf0f2', text: '#0f2f37', muted: '#4c6b73', border: '#cfe4e7', radius: '12px', shadow: 1, font: 0 },
  { id: 'garnet', name: 'Гранат', accent: '#b3173a', bg: '#ffffff', surface: '#ffffff', tint: '#f8f2f3', text: '#1f1216', muted: '#6e5c61', border: '#e8dcdf', radius: '4px', shadow: 0, font: 3 },
  { id: 'honey', name: 'Мёд', accent: '#f2b01e', bg: '#fffdf6', surface: '#ffffff', tint: '#fdf1cf', text: '#2a2417', muted: '#6d6348', border: '#eee3c3', radius: '16px', shadow: 0, font: 2 },
  { id: 'press', name: 'Журнал', accent: '#1f1f1f', bg: '#fafafa', surface: '#ffffff', tint: '#efefef', text: '#161616', muted: '#5f5f5f', border: '#d6d6d6', radius: '0px', shadow: 0, font: 5 },
  { id: 'night', name: 'Полночь', dark: true, accent: '#4860e6', bg: '#f4f6fd', surface: '#ffffff', tint: '#e6eafb', text: '#131a35', muted: '#576088', border: '#d9dff3', radius: '14px', shadow: 2, font: 0, d: { accent: '#7b93ff', bg: '#0c1124', surface: '#141b33', tint: '#1d2645', text: '#e8ecff', muted: '#9aa5cd', border: '#29335a' } },
  { id: 'copper', name: 'Медь', dark: true, accent: '#a85f2b', bg: '#f8f4f1', surface: '#ffffff', tint: '#f3e6dc', text: '#2f2520', muted: '#74645b', border: '#e6d9cf', radius: '12px', shadow: 2, font: 1, d: { accent: '#e39a62', bg: '#1f1b19', surface: '#2a2522', tint: '#38302b', text: '#f1e9e3', muted: '#b5a69b', border: '#453b35' } },
];
/** Тёмный вариант: свой или выведенный из светлого с сохранением оттенка */
function dzDark(t) {
  if (t.d) return t.d;
  const bg = dzMix(dzMix(t.text, t.accent, .06), '#0b0c0f', .62);
  let accent = t.accent, k = 0;
  while (dzContrast(accent, bg) < 5.4 && k++ < 12) accent = dzMix(accent, '#ffffff', .12);
  const text = dzMix(t.bg, '#ffffff', .2);
  return { accent, bg, surface: dzMix(bg, t.bg, .055), tint: dzMix(bg, t.bg, .12), border: dzMix(bg, t.bg, .18), text, muted: dzMix(text, bg, .36) };
}
/** Переменные CSS темы. Значения — по порядку, в котором их удобно читать в коде */
function dzThemeVars(t, dark = !!t.dark) {
  const c = dark ? dzDark(t) : t;
  const shadow = DZ_SHADOWS[t.shadow].css;
  return {
    'color-scheme': dark ? 'dark' : 'light',
    '--accent': c.accent, '--on-accent': dzOnColor(c.accent), '--link': dzLinkColor(c.accent, c.surface, c.text), '--bg': c.bg, '--surface': c.surface, '--tint': c.tint, '--text': c.text, '--muted': c.muted, '--border': c.border,
    '--ok': dark ? '#4cc38a' : '#187a4a', '--warn': dark ? '#f0b24a' : '#9a5b00', '--danger': dark ? '#ff8a80' : '#c0352b',
    '--radius': t.radius, '--space': '1', '--shadow': dark ? shadow.replace(/15 23 42/g, '0 0 0').replace(/\/ \.(\d+)/g, (m, d) => '/ ' + Math.min(.6, +('.' + d) * 3).toFixed(2).replace(/^0/, '')) : shadow,
    '--font': DZ_FONTS[t.font].css,
  };
}
const dzTheme = id => DZ_THEMES.find(t => t.id === id) || DZ_THEMES[0];
/** Имена переменных в чужих страницах, которые означают то же самое */
const DZ_ALIAS = {
  '--accent': ['--primary', '--color-primary', '--primary-color', '--accent-color', '--color-accent', '--brand', '--main-color', '--theme-600', '--theme-500'],
  '--bg': ['--background', '--color-bg', '--bg-color', '--bg-main', '--color-background', '--page-bg'],
  '--surface': ['--card', '--card-bg', '--bg-surface', '--color-surface', '--panel', '--bg-card'],
  '--tint': ['--surface-2', '--bg-alt', '--bg-soft', '--bg2'],
  '--text': ['--fg', '--color-text', '--text-color', '--text-main', '--foreground', '--ink'],
  '--muted': ['--text-muted', '--color-muted', '--text2', '--text-secondary', '--muted-text'],
  '--border': ['--border-color', '--color-border', '--line'],
  '--radius': ['--border-radius', '--r', '--rounded'],
  '--font': ['--font-family', '--font-main', '--font-sans', '--font-ui', '--font-body'],
};
/** Чем на этой странице записывать тему: свои имена переменных или имена набора */
function dzVarName(vars, name) { return name in vars ? name : (DZ_ALIAS[name] || []).find(a => a in vars && !/^[\d.]+ [\d.]+%/.test(vars[a])) || name; }

/* ---------- Куски CSS ---------- */
const DZ_CSS = {
  page: `*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); font: 16px/1.55 var(--font); -webkit-font-smoothing: antialiased; }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }`,
  core: `:where([class*="ui-"], [class*="ui-"] *) { box-sizing: border-box; }
:where([class*="ui-"]) :where(h1, h2, h3, h4, p, ul, ol, dl, dd, figure, blockquote, fieldset) { margin: 0; }
:where([class*="ui-"]):where(h1, h2, h3, h4, p, ul, ol, dl, figure, blockquote) { margin: 0; }
:where([class*="ui-"]) :where(h1, h2, h3, h4), :where(h1, h2, h3, h4):where([class*="ui-"]) { line-height: 1.15; letter-spacing: -.015em; text-wrap: balance; }
:where([class*="ui-"]) :where(a), :where(a):where([class*="ui-"]) { color: inherit; text-decoration: none; }
:where([class*="ui-"]) :where(img, video) { display: block; max-width: 100%; }
:where([class*="ui-"]) :where(button, input, select, textarea) { font: inherit; color: inherit; }
:where([class*="ui-"]) :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`,
  type: `.ui-h1 { font-size: clamp(34px, 5.4vw, 62px); font-weight: 750; line-height: 1.04; letter-spacing: -.03em; }
.ui-h2 { font-size: clamp(26px, 3.4vw, 40px); font-weight: 700; line-height: 1.15; letter-spacing: -.025em; }
.ui-h3 { font-size: 20px; font-weight: 650; }
.ui-h4 { font-size: 16px; font-weight: 650; letter-spacing: 0; }
.ui-lead { max-width: 60ch; font-size: clamp(17px, 1.5vw, 20px); color: var(--muted); text-wrap: pretty; }
.ui-muted { color: var(--muted); }
.ui-small { font-size: 14px; }
.ui-num { font-variant-numeric: tabular-nums; }
.ui-link { color: var(--link); font-weight: 600; }
.ui-link:hover { text-decoration: underline; text-underline-offset: 3px; }`,
  layout: `.ui-sec { padding: calc(clamp(44px, 7vw, 92px) * var(--space)) 0; }
.ui-sec.ui-tint { background: var(--tint); }
.ui-wrap { width: min(1160px, 100% - 40px); margin-inline: auto; }
.ui-wrap.ui-narrow { width: min(760px, 100% - 40px); }
.ui-stack { display: flex; flex-direction: column; gap: calc(16px * var(--space)); }
.ui-stack.ui-tight { gap: calc(6px * var(--space)); }
.ui-stack.ui-loose { gap: calc(32px * var(--space)); }
.ui-row { display: flex; flex-wrap: wrap; align-items: center; gap: calc(12px * var(--space)); }
.ui-row.ui-spread { justify-content: space-between; }
.ui-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--min, 260px)), 1fr)); gap: calc(20px * var(--space)); }
.ui-split { display: grid; grid-template-columns: 1fr 1fr; align-items: center; gap: clamp(28px, 5vw, 72px); }
.ui-head { display: grid; gap: 12px; margin-bottom: calc(clamp(24px, 3.6vw, 44px) * var(--space)); }
.ui-center { text-align: center; justify-items: center; }
.ui-grow { flex: 1 1 0; min-width: 0; }
@media (max-width: 800px) { .ui-split { grid-template-columns: 1fr; } }`,
  icon: `.ui-ic { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.ui-ic[fill="currentColor"] { fill: currentColor; }
.ui-tile { display: grid; place-items: center; width: 44px; height: 44px; flex: none; border-radius: calc(var(--radius) * .8); background: color-mix(in srgb, var(--accent) 13%, var(--surface)); color: var(--link); }`,
  btn: `.ui-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; padding: 0 20px; border: 1px solid transparent; border-radius: calc(var(--radius) * .8); background: var(--accent); color: var(--on-accent); font-weight: 600; line-height: 1.2; cursor: pointer; transition: background .15s, border-color .15s, transform .1s; }
.ui-btn:hover { background: color-mix(in srgb, var(--accent) 86%, var(--text)); }
.ui-btn:active { transform: scale(.98); }
.ui-btn.ui-alt { background: var(--surface); border-color: var(--border); color: var(--text); }
.ui-btn.ui-alt:hover { background: var(--tint); }
.ui-btn.ui-plain { background: transparent; color: var(--link); }
.ui-btn.ui-plain:hover { background: color-mix(in srgb, var(--accent) 10%, transparent); }
.ui-btn.ui-sm { min-height: 36px; padding: 0 14px; font-size: 14px; }
.ui-btn.ui-square { width: 40px; min-height: 40px; padding: 0; }
.ui-btn.ui-block { width: 100%; }`,
  card: `.ui-card { padding: calc(22px * var(--space)); border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); color: var(--text); box-shadow: var(--shadow); min-width: 0; }
.ui-card.ui-flush { padding: 0; overflow: hidden; }
.ui-card.ui-flat { box-shadow: none; }
.ui-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: calc(16px * var(--space)) calc(20px * var(--space)); border-bottom: 1px solid var(--border); }`,
  field: `.ui-field { display: grid; gap: 6px; font-size: 14px; font-weight: 550; }
.ui-field small { color: var(--muted); font-weight: 400; }
.ui-input { width: 100%; min-height: 46px; padding: 10px 14px; border: 1px solid var(--border); border-radius: calc(var(--radius) * .7); background: var(--surface); color: var(--text); font-size: 16px; font-weight: 400; }
.ui-input::placeholder { color: color-mix(in srgb, var(--muted) 80%, transparent); }
.ui-input:focus { outline: 2px solid color-mix(in srgb, var(--accent) 55%, transparent); outline-offset: 0; border-color: var(--accent); }
textarea.ui-input { min-height: 110px; resize: vertical; }`,
  check: `.ui-check { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; }
.ui-check input { width: 20px; height: 20px; margin: 2px 0 0; flex: none; accent-color: var(--accent); }
.ui-switch { display: flex; align-items: center; justify-content: space-between; gap: 16px; cursor: pointer; }
.ui-switch input { appearance: none; position: relative; width: 44px; height: 26px; margin: 0; flex: none; border-radius: 13px; background: color-mix(in srgb, var(--muted) 45%, var(--surface)); cursor: pointer; transition: background .15s; }
.ui-switch input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / .3); transition: transform .15s; }
.ui-switch input:checked { background: var(--accent); }
.ui-switch input:checked::after { transform: translateX(18px); }`,
  badge: `.ui-badge { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 99px; background: var(--tint); color: var(--text); font-size: 13px; font-weight: 600; line-height: 1.4; white-space: nowrap; }
.ui-badge.ui-ok { background: color-mix(in srgb, var(--ok) 14%, var(--surface)); color: var(--ok); }
.ui-badge.ui-warn { background: color-mix(in srgb, var(--warn) 15%, var(--surface)); color: var(--warn); }
.ui-badge.ui-danger { background: color-mix(in srgb, var(--danger) 13%, var(--surface)); color: var(--danger); }
.ui-badge.ui-accent { background: color-mix(in srgb, var(--accent) 13%, var(--surface)); color: var(--link); }`,
  avatar: `.ui-avatar { display: inline-grid; place-items: center; width: 40px; height: 40px; flex: none; border-radius: 50%; background: color-mix(in srgb, var(--accent) 16%, var(--surface)); color: color-mix(in srgb, var(--accent) 80%, var(--text)); font-size: 14px; font-weight: 700; overflow: hidden; }
.ui-avatar.ui-lg { width: 72px; height: 72px; font-size: 24px; }`,
  item: `.ui-list { display: grid; padding: 0; list-style: none; }
.ui-item { display: flex; align-items: center; gap: 14px; padding: calc(13px * var(--space)) calc(20px * var(--space)); }
.ui-item + .ui-item { border-top: 1px solid var(--border); }
.ui-item > .ui-grow > b { display: block; font-weight: 600; overflow-wrap: anywhere; }
.ui-item > .ui-grow > span { color: var(--muted); font-size: 14px; }`,
  ticks: `.ui-ticks { display: grid; gap: 11px; padding: 0; list-style: none; }
.ui-ticks li { display: flex; gap: 10px; }
.ui-ticks .ui-ic { margin-top: 3px; color: var(--link); width: 18px; height: 18px; stroke-width: 2.4; }`,
  alert: `.ui-alert { display: flex; gap: 12px; padding: 14px 18px; border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--border)); border-radius: var(--radius); background: color-mix(in srgb, var(--accent) 8%, var(--surface)); color: var(--text); }
.ui-alert > .ui-ic { margin-top: 2px; color: var(--link); }
.ui-alert.ui-warn { border-color: color-mix(in srgb, var(--warn) 35%, var(--border)); background: color-mix(in srgb, var(--warn) 9%, var(--surface)); }
.ui-alert.ui-warn > .ui-ic { color: var(--warn); }`,
  progress: `.ui-progress { height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--accent) 16%, var(--surface)); overflow: hidden; }
.ui-progress > i { display: block; width: var(--value, 50%); height: 100%; border-radius: 4px; background: var(--accent); }`,
  divider: `.ui-divider { width: 100%; height: 1px; margin: 8px 0; border: 0; background: var(--border); }`,
  table: `.ui-scroll { overflow-x: auto; }
.ui-table { width: 100%; border-collapse: collapse; font-size: 15px; }
.ui-table th { padding: 11px 16px; background: color-mix(in srgb, var(--tint) 60%, var(--surface)); color: var(--muted); font-size: 13.5px; font-weight: 600; text-align: left; white-space: nowrap; }
.ui-table td { padding: calc(12px * var(--space)) 16px; border-top: 1px solid var(--border); }
.ui-table tbody tr:hover td { background: color-mix(in srgb, var(--accent) 5%, transparent); }
.ui-table .ui-right { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }`,
  tabs: `.ui-tabs { display: grid; gap: 18px; }
.ui-tabs > input { position: absolute; opacity: 0; pointer-events: none; }
.ui-tabs-bar { display: flex; gap: 4px; padding: 4px; border-radius: calc(var(--radius) * .9); background: var(--tint); overflow-x: auto; }
.ui-tabs-bar label { flex: 1 0 auto; padding: 9px 16px; border-radius: calc(var(--radius) * .7); color: var(--muted); font-weight: 600; text-align: center; white-space: nowrap; cursor: pointer; }
.ui-tabs-page { display: none; }
.ui-tabs > input:nth-of-type(1):checked ~ .ui-tabs-bar label:nth-child(1), .ui-tabs > input:nth-of-type(2):checked ~ .ui-tabs-bar label:nth-child(2), .ui-tabs > input:nth-of-type(3):checked ~ .ui-tabs-bar label:nth-child(3), .ui-tabs > input:nth-of-type(4):checked ~ .ui-tabs-bar label:nth-child(4) { background: var(--surface); color: var(--text); box-shadow: 0 1px 3px rgb(0 0 0 / .12); }
.ui-tabs > input:nth-of-type(1):checked ~ .ui-tabs-page:nth-of-type(2), .ui-tabs > input:nth-of-type(2):checked ~ .ui-tabs-page:nth-of-type(3), .ui-tabs > input:nth-of-type(3):checked ~ .ui-tabs-page:nth-of-type(4), .ui-tabs > input:nth-of-type(4):checked ~ .ui-tabs-page:nth-of-type(5) { display: block; }`,
  acc: `.ui-acc { border-bottom: 1px solid var(--border); }
.ui-acc summary { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 2px; font-size: 17px; font-weight: 600; list-style: none; cursor: pointer; }
.ui-acc summary::-webkit-details-marker { display: none; }
.ui-acc summary::after { content: ""; width: 9px; height: 9px; flex: none; margin: -4px 6px 0; border: solid var(--muted); border-width: 0 2px 2px 0; transform: rotate(45deg); transition: transform .2s; }
.ui-acc[open] summary::after { margin-top: 4px; transform: rotate(-135deg); }
.ui-acc > :not(summary) { max-width: 68ch; padding: 0 2px 20px; color: var(--muted); }`,
  modal: `.ui-modal { width: min(460px, 100vw - 32px); padding: 26px; border: 1px solid var(--border); border-radius: calc(var(--radius) * 1.3); background: var(--surface); color: var(--text); box-shadow: 0 24px 80px rgb(0 0 0 / .3); }
.ui-modal::backdrop { background: rgb(10 14 24 / .5); }`,
  app: `.ui-app { display: grid; grid-template-columns: 252px minmax(0, 1fr); min-height: 100vh; }
.ui-app > .ui-side { position: sticky; top: 0; height: 100vh; overflow-y: auto; }
.ui-app-main { display: flex; flex-direction: column; min-width: 0; }
.ui-app-body { display: grid; align-content: start; gap: calc(20px * var(--space)); flex: 1; padding: calc(24px * var(--space)); }
.ui-app-body > *, .ui-two > * { min-width: 0; }
.ui-two { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); align-items: start; gap: calc(20px * var(--space)); }
.ui-app > .ui-tabbar { display: none; }
@media (max-width: 1000px) { .ui-two { grid-template-columns: 1fr; } }
@media (max-width: 800px) { .ui-app { grid-template-columns: minmax(0, 1fr); } .ui-app > .ui-side { display: none; } .ui-app > .ui-tabbar { display: grid; } .ui-app-body { padding: 16px; } }`,
  media: `.ui-photo { position: relative; display: grid; place-items: center; min-height: 200px; border-radius: var(--radius); background: linear-gradient(135deg, color-mix(in srgb, var(--accent) 26%, var(--tint)), var(--tint) 70%); color: color-mix(in srgb, var(--accent) 60%, var(--tint)); overflow: hidden; }
.ui-photo > .ui-ic { width: 40px; height: 40px; stroke-width: 1.4; }
.ui-photo > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.ui-video { width: 100%; aspect-ratio: 16 / 9; border: 0; border-radius: var(--radius); background: var(--text); }`,
};
