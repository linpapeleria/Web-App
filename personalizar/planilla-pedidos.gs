// Guarda los pedidos del formulario "Personaliza tu agenda" en esta planilla.
const HOJA = "Pedidos";
const COLUMNAS = ["Fecha", "Pedido", "Nombre en la agenda", "Gmail", "Versión", "Formato", "Tamaño", "Color", "Sección a medida", "Total", "Estado", "Pedido completo"];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents);
    const libro = SpreadsheetApp.getActiveSpreadsheet();
    const hoja = libro.getSheetByName(HOJA) || libro.insertSheet(HOJA);
    if (hoja.getLastRow() === 0) {
      hoja.appendRow(COLUMNAS);
      hoja.setFrozenRows(1);
      hoja.getRange(1, 1, 1, COLUMNAS.length).setFontWeight("bold");
    }
    const filas = hoja.getLastRow() - 1;
    const yaEsta = filas > 0 ? hoja.getRange(2, 2, filas, 1).getValues().flat() : [];
    if (!yaEsta.includes(texto(d.pedido))) {
      hoja.appendRow([new Date(), texto(d.pedido), texto(d.nombre), texto(d.mail), texto(d.version), texto(d.formato),
        texto(d.tamano), texto(d.color), texto(d.seccion), Number(d.total) || 0, "Pendiente", texto(d.mensaje)]);
    }
    return ContentService.createTextOutput("ok");
  } finally {
    lock.releaseLock();
  }
}

// Evita que un texto que empieza con = + - @ se lea como fórmula
function texto(x) {
  const t = String(x == null ? "" : x).slice(0, 3000);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}
