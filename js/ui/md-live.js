/* ============================================================
   «Живой» режим Markdown: документ виден оформленным, щелчок по
   блоку открывает его исходный текст для правки (как в Obsidian)
   ============================================================ */
function mdLiveInit() { }
/** Показать вкладку в #mdLive (вызывается при каждом applyViewLayout) */
function mdLiveShow(tab) { $('#mdLive').hidden = false; }
function mdLiveHide() { $('#mdLive').hidden = true; }
/** Текст модели изменился (правка в самом режиме, ИИ, отмена) */
function mdLiveOnChange(tab) { }
