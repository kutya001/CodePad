/* ============================================================
   Шаблоны новых проектов
   ============================================================ */
const PROJECT_TEMPLATES = [
  {
    id: 'web', name: 'Сайт: HTML + CSS + JS', icon: 'globe', color: '--c-html', open: 'index.html', dirs: ['img'],
    desc: 'Страница, стили и скрипт. Просмотр обновляется сразу при правке.',
    files: name => ({
      'index.html': `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${name}</title>
    <link rel="stylesheet" href="css/style.css">
</head>
<body>
    <header class="header">
        <a class="logo" href="#">${name}</a>
        <nav class="nav">
            <a href="#about">О проекте</a>
            <a href="#contacts">Контакты</a>
        </nav>
    </header>

    <main>
        <section class="hero">
            <h1>Привет!</h1>
            <p>Это заготовка сайта. Меняйте файлы слева — просмотр справа обновляется сам.</p>
            <button id="hello" class="btn" type="button">Нажми меня</button>
            <p id="counter" class="muted"></p>
        </section>

        <section id="about" class="section">
            <h2>О проекте</h2>
            <div class="cards">
                <article class="card">
                    <h3>HTML</h3>
                    <p>Разметка страницы — <code>index.html</code>.</p>
                </article>
                <article class="card">
                    <h3>CSS</h3>
                    <p>Оформление — <code>css/style.css</code>.</p>
                </article>
                <article class="card">
                    <h3>JavaScript</h3>
                    <p>Поведение — <code>js/app.js</code>.</p>
                </article>
            </div>
        </section>

        <section id="contacts" class="section">
            <h2>Контакты</h2>
            <p>Почта: <a href="mailto:hello@example.com">hello@example.com</a></p>
        </section>
    </main>

    <footer class="footer">© 2026 ${name}</footer>

    <script src="js/app.js"></script>
</body>
</html>
`,
      'css/style.css': `:root {
    --color-primary: #2563eb;
    --color-text: #1f2937;
    --color-muted: #6b7280;
    --color-bg: #f8fafc;
    --radius: 14px;
}

*, *::before, *::after { box-sizing: border-box; }

body {
    margin: 0;
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    line-height: 1.6;
    color: var(--color-text);
    background: var(--color-bg);
}

.header {
    position: sticky;
    top: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 32px;
    background: rgba(255, 255, 255, .9);
    backdrop-filter: blur(8px);
    box-shadow: 0 1px 0 rgba(15, 23, 42, .08);
}
.logo { font-weight: 800; color: var(--color-primary); text-decoration: none; }
.nav a { margin-left: 20px; color: var(--color-text); text-decoration: none; }
.nav a:hover { color: var(--color-primary); }

.hero { padding: 80px 32px; text-align: center; }
.hero h1 { font-size: 48px; margin: 0 0 12px; }

.section { max-width: 1000px; margin: 0 auto; padding: 48px 32px; }

.cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 16px;
}
.card {
    padding: 20px;
    border-radius: var(--radius);
    background: #fff;
    box-shadow: 0 6px 24px rgba(15, 23, 42, .08);
}

.btn {
    padding: 12px 22px;
    border: 0;
    border-radius: 10px;
    background: var(--color-primary);
    color: #fff;
    font: inherit;
    cursor: pointer;
    transition: transform .15s, filter .15s;
}
.btn:hover { filter: brightness(1.08); transform: translateY(-1px); }

.muted { color: var(--color-muted); }
.footer { padding: 32px; text-align: center; color: var(--color-muted); }

@media (max-width: 640px) {
    .header { padding: 12px 16px; }
    .hero h1 { font-size: 34px; }
}
`,
      'js/app.js': `// Скрипт страницы. То, что выводит console.log, видно в консоли просмотра.
const button = document.querySelector('#hello');
const counter = document.querySelector('#counter');
let clicks = 0;

button.addEventListener('click', () => {
    clicks++;
    counter.textContent = \`Нажатий: \${clicks}\`;
    console.log('Кнопка нажата', clicks);
});
`,
      'README.md': `# ${name}\n\nСайт из трёх файлов:\n\n| Файл | Что внутри |\n|------|------------|\n| \`index.html\` | разметка |\n| \`css/style.css\` | оформление |\n| \`js/app.js\` | поведение |\n\nКартинки кладите в папку \`img/\`.\n`,
    }),
  },
  {
    id: 'sql', name: 'SQL-скрипты (MS SQL)', icon: 'database', color: '--c-sql', open: 'queries/01_продажи_за_месяц.sql',
    desc: 'Папки для запросов и процедур, пример отчёта на T-SQL.',
    files: name => ({
      'README.md': `# ${name}\n\nSQL-скрипты для MS SQL Server.\n\n- \`queries/\` — запросы\n- \`procedures/\` — хранимые процедуры\n`,
      'queries/01_продажи_за_месяц.sql': `-- Продажи за текущий месяц по клиентам
DECLARE @DateFrom DATE = DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1);
DECLARE @DateTo   DATE = EOMONTH(@DateFrom);

SELECT
    c.Id,
    c.Name,
    SUM(o.Amount) AS Total
FROM dbo.Orders AS o WITH (NOLOCK)
JOIN dbo.Clients AS c ON c.Id = o.ClientId
WHERE o.OrderDate BETWEEN @DateFrom AND @DateTo
GROUP BY c.Id, c.Name
ORDER BY Total DESC;
`,
      'procedures/usp_ClientReport.sql': `CREATE OR ALTER PROCEDURE dbo.usp_ClientReport
    @DateFrom DATE,
    @DateTo DATE
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        DROP TABLE IF EXISTS #Sales;

        SELECT o.ClientId, SUM(o.Amount) AS Total
        INTO #Sales
        FROM dbo.Orders AS o
        WHERE o.OrderDate BETWEEN @DateFrom AND @DateTo
        GROUP BY o.ClientId;

        SELECT c.Name, s.Total
        FROM #Sales AS s
        JOIN dbo.Clients AS c ON c.Id = s.ClientId
        ORDER BY s.Total DESC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END
GO
`,
    }),
  },
  {
    id: 'vba', name: 'Макросы Excel (VBA)', icon: 'code', color: '--c-vba', open: 'Module1.bas',
    desc: 'Модуль .bas в Windows-1251 — готов к импорту в редактор VBA.',
    files: name => ({
      'README.md': `# ${name}\n\nМодули VBA. Экспортируйте их из редактора VBA (Файл → Экспорт), правьте здесь и импортируйте обратно.\nФайлы .bas и .cls сохраняются в Windows-1251, поэтому кириллица не ломается.\n`,
      'Module1.bas': `Attribute VB_Name = "Module1"
Option Explicit

' Пример: заполняет активный лист таблицей умножения
Public Sub ТаблицаУмножения()
    On Error GoTo ErrHandler
    Dim ws As Worksheet, i As Long, j As Long
    Set ws = ActiveSheet
    Application.ScreenUpdating = False
    For i = 1 To 9
        For j = 1 To 9
            ws.Cells(i, j).Value = i * j
        Next j
    Next i
ExitHere:
    Application.ScreenUpdating = True
    Exit Sub
ErrHandler:
    MsgBox "Ошибка " & Err.Number & ": " & Err.Description, vbCritical
    Resume ExitHere
End Sub
`,
    }),
  },
  {
    id: 'docs', name: 'Документация (Markdown)', icon: 'book', color: '--c-md', open: 'README.md', dirs: ['docs/images'],
    desc: 'README и папка docs с примером оформления.',
    files: name => ({
      'README.md': `# ${name}\n\nКраткое описание проекта.\n\n## Содержание\n\n- [Руководство](docs/guide.md)\n\n## Задачи\n\n- [x] Создать проект\n- [ ] Написать документацию\n`,
      'docs/guide.md': `# Руководство\n\n## Установка\n\n1. Скачайте файлы.\n2. Откройте \`index.html\`.\n\n## Таблица\n\n| Параметр | Значение |\n|----------|---------:|\n| Версия | 1.0 |\n\n> Картинки кладите в \`docs/images\`.\n`,
    }),
  },
  {
    id: 'json', name: 'Данные JSON', icon: 'braces', color: '--c-json', open: 'data/clients.json',
    desc: 'Пример набора данных — дерево, таблица, проверка.',
    files: name => ({
      'README.md': `# ${name}\n\nНаборы данных в формате JSON.\n`,
      'data/clients.json': JSON.stringify([
        { id: 1, name: 'ОсОО «Альфа»', city: 'Бишкек', balance: 125000.5, active: true },
        { id: 2, name: 'ИП Асанов', city: 'Ош', balance: 48200, active: true },
        { id: 3, name: 'ОсОО «Бета»', city: 'Каракол', balance: 0, active: false },
      ], null, 2) + '\n',
    }),
  },
  { id: 'empty', name: 'Пустой проект', icon: 'folder', color: '--c-txt', open: null, desc: 'Без файлов — начните с нуля.', files: () => ({}) },
];

/** Файлы шаблона в байтах с правильной кодировкой и переводом строк */
function templateBytes(tpl, name) {
  const out = {};
  for (const [path, text] of Object.entries(tpl.files(name))) {
    const t = typeFor(path);
    const d = fileDefaults(t);
    const body = d.eol === 'CRLF' ? text.replace(/\r?\n/g, '\r\n') : text;
    out[path] = encodeText(body, d.encoding).bytes;
  }
  return out;
}
