/* ============================================================
   Визуальный конструктор HTML: точка входа
   ============================================================ */
function designInit() { }
/** Показать конструктор для вкладки (вызывается при каждом applyViewLayout) */
function designShow(tab) { $('#designer').hidden = false; }
function designHide() { $('#designer').hidden = true; }
/** Текст модели изменился (правка из конструктора, ИИ, отмена) */
function designOnChange(tab) { }
