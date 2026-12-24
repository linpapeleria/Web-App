// Letras Todo en Uno para Windows: la misma app de la web, guardada adentro del programa.
// Se sirve con la dirección app://letras/ para que funcione igual que en el navegador y sin internet.
// El lápiz de la tableta (con presión) llega igual que en Chrome: por Windows Ink.
const { app, BrowserWindow, protocol, net, shell, Menu } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const WWW = path.join(__dirname, "www");
let win = null;

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle("app", (req) => {
      let p = decodeURIComponent(new URL(req.url).pathname);
      if (p.endsWith("/")) p += "index.html";
      const f = path.normalize(path.join(WWW, p));
      if (!f.startsWith(WWW)) return new Response("No", { status: 403 });
      return net.fetch(pathToFileURL(f).toString());
    });
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({
      width: 1280, height: 860, minWidth: 420, minHeight: 560,
      title: "Letras Todo en Uno", backgroundColor: "#FAF6F2",
      icon: path.join(WWW, "icons", "icono-512.png"),
      webPreferences: { contextIsolation: true, sandbox: true },
    });
    // al bajar algo (PDF, fuente, SVG) Windows pregunta dónde guardarlo
    win.webContents.session.on("will-download", (_e, item) => item.setSaveDialogOptions({ title: "Guardar", defaultPath: path.join(app.getPath("downloads"), item.getFilename()) }));
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
    win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://")) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
    // F12 o Ctrl+Mayús+I abre las herramientas de desarrollo (para revisar errores); F5 recarga
    win.webContents.on("before-input-event", (_e, i) => {
      if (i.type !== "keyDown") return;
      if (i.key === "F12" || (i.control && i.shift && i.key.toLowerCase() === "i")) win.webContents.toggleDevTools();
      if (i.key === "F5") win.webContents.reload();
    });
    win.loadURL("app://letras/index.html");
  });
  app.on("window-all-closed", () => app.quit());
}
