/* Логика инструментов текста, умного ввода и переноса настроек — без браузера */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { load } = require('./load.js');
const cp = load();
const same = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);

test('Строки: сортировка, повторы, пробелы, соединение сохраняют конец файла', () => {
  assert.equal(cp.textLineOp('б\nа\n', 'sortAsc'), 'а\nб\n');
  assert.equal(cp.textLineOp('a 10\r\na 9\r\nx', 'sortNumAsc'), 'a 9\r\na 10\r\nx');
  assert.equal(cp.textLineOp('1\n1\n\n2\n1', 'unique'), '1\n\n2');
  assert.equal(cp.textLineOp('a\n  \n\nb', 'noBlank'), 'a\nb');
  assert.equal(cp.textLineOp('  a   b  ', 'squeeze'), '  a b ');
  assert.equal(cp.textLineOp('a \n  b\n c', 'join'), 'a b c');
  assert.equal(cp.textWrapLines('aa bb cc', 5), 'aa bb\ncc');
});
test('Список для IN: числа, строки, кириллица, кавычки, ведущие нули', () => {
  assert.equal(cp.textToSqlList('1\n2\n'), '(1, 2)');
  assert.equal(cp.textToSqlList("Ош\nO'Neil"), "(N'Ош', 'O''Neil')");
  assert.equal(cp.textToSqlList('001\n002'), "('001', '002')");
});
test('Регистр, раскладка, кодирование', () => {
  assert.equal(cp.textCase('иван ПЕТРОВ', 'proper'), 'Иван Петров');
  assert.equal(cp.textCase('client name', 'camel'), 'clientName');
  assert.equal(cp.textCase('ClientName', 'snake'), 'client_name');
  assert.equal(cp.textSwitchLayout('ghbdtn'), 'привет');
  assert.equal(cp.textSwitchLayout('руддщ'), 'hello');
  assert.equal(cp.textBase64Decode(cp.textBase64Encode('Привет, мир 👋')), 'Привет, мир 👋');
  assert.equal(cp.textFromHex(cp.textToHex('Ёж')), 'Ёж');
  assert.equal(cp.textHtmlDecode(cp.textHtmlEncode('<a href="x">&</a>')), '<a href="x">&</a>');
});
test('MD5 совпадает с эталоном на разных длинах', () => {
  for (const s of ['', 'abc', 'Привет', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'я'.repeat(500)])
    assert.equal(cp.textMd5(s), crypto.createHash('md5').update(s, 'utf8').digest('hex'));
});
test('Столбец чисел и сводка', () => {
  same(cp.textColumnNumbers(3, { start: 8, step: 1, pad: true }), ['08', '09', '10']);
  same(cp.textColumnNumbers(4, { start: 1, step: 1, repeat: 2 }), ['1', '1', '2', '2']);
  const s = cp.textNumStats('1 200,50\n-0,5\nитого');
  assert.equal(s.count, 2); assert.equal(s.sum, 1200);
});
test('Число в строке: соседние столбцы не склеиваются', () => {
  assert.equal(cp.textLineOp('10\t1\n5\t100\n7\t3', 'sortNumAsc'), '5\t100\n7\t3\n10\t1');
  assert.equal(cp.textLineOp('Заказ 13 1\nЗаказ 12 45', 'sortNumAsc'), 'Заказ 12 45\nЗаказ 13 1');
  assert.equal(cp.textNumOf('итого 1 234 567,5 сом'), 1234567.5);
  assert.equal(cp.textNumOf('12 4500'), 12);
});
test('Автозакрытие тегов и блоков', () => {
  assert.equal(cp.smartCloseTag('<div class="a">', ''), 'div');
  assert.ok(!cp.smartCloseTag('<br>', ''));
  assert.ok(!cp.smartCloseTag('<div>', '</div>'));
  assert.match(cp.smartBlockEnd('vba', ['Sub A()'], 0) || '', /End Sub/);
  assert.ok(!cp.smartBlockEnd('vba', ['If a Then b = 1'], 0));
  assert.ok(!cp.smartBlockEnd('vba', ['Sub A()', 'End Sub'], 0));
});
test('Определение языка: уверенные случаи и обычный текст', () => {
  const t = cp.smartDetectType;
  assert.equal(t('select a from dbo.T where x = 1'), 'sql');
  assert.equal(t('-- отчёт\nWITH x AS (SELECT 1 a) SELECT * FROM x'), 'sql');
  assert.equal(t('{"a": [1, 2]}'), 'json');
  assert.equal(t('Option Explicit\nSub A()\nEnd Sub'), 'vba');
  assert.equal(t('<!DOCTYPE html><html></html>'), 'html');
  assert.equal(t('.btn { color: red; }'), 'css');
  assert.equal(t('const a = 1;\nconsole.log(a);'), 'js');
  assert.equal(t('# План\n\n- [ ] дело\n- [x] другое\n'), 'md');
  for (const s of ['Привет, как дела?', 'Выбрать из списка (одно)', 'select the best option', 'Купить: молоко, хлеб; сыр.', 'update from the team'])
    assert.equal(t(s), null, s);
});
test('Перенос настроек: простой вид, прежний выбор светлой темы сохраняется', () => {
  const s = cp.settingsMigrate({ theme: 'light', sidebar: true, rightPanel: true, mdMode: 'preview', fontSize: 18 });
  assert.equal(s.theme, 'light'); assert.equal(s.sidebar, false); assert.equal(s.rightPanel, false); assert.equal(s.mdMode, 'preview'); assert.equal(s.fontSize, 18);
  assert.equal(cp.settingsMigrate({ theme: 'dark' }).theme, 'classic');
  // повторно не трогаем: пользователь мог всё вернуть
  same(cp.settingsMigrate({ ver: 3, theme: 'dark', sidebar: true }), { ver: 3, theme: 'dark', sidebar: true });
  same(cp.settingsMigrate(null), { ver: 3 });
});
