/* ============================================================
   Таблицы в тексте: разбор CSV/TSV и перевод в JSON, SQL, Markdown.
   Чистые функции без DOM. Окно таблицы — ui/table-view.js.
   ============================================================ */

/** Разделитель столбцов: тот, что чаще и ровнее встречается вне кавычек в первых строках */
function tableDelim(text) {
  const score = { ';': 0, '\t': 0, ',': 0, '|': 0 };
  const head = text.slice(0, 20000).replace(/"(?:[^"]|"")*"/g, '').split(/\r\n|\r|\n/).filter(Boolean).slice(0, 20);
  for (const d in score) {
    const n = head.map(l => l.split(d).length - 1), min = Math.min(...n), max = Math.max(...n);
    score[d] = min > 0 ? min * (min === max ? 10 : 3) : max * 0.1;
  }
  const best = Object.keys(score).sort((a, b) => score[b] - score[a])[0];
  return score[best] > 0 ? best : ';';
}
/** Строки таблицы: [{ cells, line }], line — номер строки файла. Кавычки, "" и переносы внутри ячеек */
function tableParse(text, d = tableDelim(text), max = 200000) {
  const rows = []; let cells = [], line = 1, start = 1, i = text.charCodeAt(0) === 0xFEFF ? 1 : 0;
  const n = text.length;
  const push = () => { if (cells.length > 1 || cells[0] !== '') rows.push({ cells, line: start }); cells = []; };
  while (i <= n) {
    let v = '';
    if (text[i] === '"') {
      let j = i + 1;
      for (;;) {
        const q = text.indexOf('"', j);
        if (q < 0) { v += text.slice(j); j = n; break; }
        v += text.slice(j, q);
        if (text[q + 1] === '"') { v += '"'; j = q + 2; } else { j = q + 1; break; }
      }
      line += (v.match(/\r\n|\r|\n/g) || []).length; i = j;
    }
    let j = i; while (j < n && text[j] !== d && text[j] !== '\n' && text[j] !== '\r') j++;
    cells.push(v + text.slice(i, j)); i = j;
    if (i < n && text[i] === d) { i++; continue; }
    push();
    if (i >= n || rows.length >= max) break;
    i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1; line++; start = line;
    if (i >= n) break;
  }
  return rows;
}
/** Число в записи 1 234,56 или 1234.56; NaN — не число */
function tableNum(s) {
  const t = String(s).trim().replace(/[\s\u00A0\u202F]/g, '');
  if (!/^[-+]?\d+(?:[.,]\d+)?$/.test(t)) return NaN;
  return parseFloat(t.replace(',', '.'));
}
/** Код с ведущим нулём (ИНН, счёт) или длиннее 15 цифр — текст, а не число */
const tableIsCode = s => /^\s*[-+]?0\d/.test(s) || s.replace(/\D/g, '').length > 15;
/** Имена столбцов: непустые и разные */
function tableHead(cells, width) {
  const seen = new Set();
  return Array.from({ length: width }, (_, i) => {
    const base = (cells[i] || '').trim() || 'Столбец ' + (i + 1); let name = base;
    for (let k = 2; seen.has(name.toLowerCase()); k++) name = `${base} ${k}`;
    seen.add(name.toLowerCase()); return name;
  });
}
/** Столбцы, где все непустые значения — числа */
function tableNumCols(cols, rows) {
  return cols.map((_, i) => { let any = false; for (const r of rows) { const v = r[i]; if (v == null || v === '') continue; if (tableIsCode(v) || Number.isNaN(tableNum(v))) return false; any = true; } return any; });
}
function tableToCsv(cols, rows, d = ';') {
  const q = v => { v = v == null ? '' : String(v); return v.includes(d) || /["\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return [cols, ...rows].map(r => cols.map((_, i) => q(r[i])).join(d)).join('\r\n');
}
function tableToJson(cols, rows) {
  const num = tableNumCols(cols, rows);
  return JSON.stringify(rows.map(r => Object.fromEntries(cols.map((c, i) => [c, r[i] == null || r[i] === '' ? null : num[i] ? tableNum(r[i]) : r[i]]))), null, 2);
}
function tableToMd(cols, rows) {
  const c = v => String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\r\n|\r|\n/g, '<br>').trim(), num = tableNumCols(cols, rows);
  return ['| ' + cols.map(c).join(' | ') + ' |', '| ' + num.map(n => n ? '---:' : '---').join(' | ') + ' |', ...rows.map(r => '| ' + cols.map((_, i) => c(r[i])).join(' | ') + ' |')].join('\n') + '\n';
}
/** INSERT для MS SQL: порциями по 1000 строк — больше сервер не примет */
function tableToSql(cols, rows, name = 'dbo.Таблица') {
  const num = tableNumCols(cols, rows), id = s => '[' + s.replace(/]/g, ']]') + ']';
  const val = (v, i) => v == null || v === '' ? 'NULL' : num[i] ? String(v).trim().replace(/[\s\u00A0\u202F]/g, '').replace(',', '.').replace(/^\+/, '') : "N'" + String(v).replace(/'/g, "''") + "'";
  const out = [];
  for (let k = 0; k < rows.length; k += 1000) out.push(`INSERT INTO ${name} (${cols.map(id).join(', ')})\r\nVALUES\r\n` + rows.slice(k, k + 1000).map(r => '    (' + cols.map((_, i) => val(r[i], i)).join(', ') + ')').join(',\r\n') + ';\r\n');
  return out.join('\r\n');
}
