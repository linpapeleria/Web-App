// puente chiquito entre Windows y la app: los PDF que se abren con doble clic y el inicio de sesión de Google Drive
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("cuadernoPC", {
  alAbrirPdf: cb => ipcRenderer.on("abrir-pdf", (_e, f) => cb(f)),
  listo: () => ipcRenderer.send("listo"),
  drive: ipcRenderer.sendSync("drive-disponible") ? {
    token: opciones => ipcRenderer.invoke("drive-token", opciones),
    // solo "todo" quita el permiso; un pase vencido no hace falta borrarlo
    olvidar: opciones => opciones?.todo ? ipcRenderer.invoke("drive-olvidar") : Promise.resolve(),
  } : null,
});
