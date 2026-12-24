// Cuaderno Todo en Uno para Windows: la misma app de la web, guardada adentro del programa.
// Se sirve con la dirección app://cuaderno/ para que funcione igual que en el navegador y sin internet.
const { app, BrowserWindow, protocol, net, shell, ipcMain, Menu, safeStorage } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const crearDrive = require("./drive.js");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const WWW = path.join(__dirname, "www");
// El secreto del cliente de escritorio no está en el repositorio: lo agrega GitHub al armar el instalador.
const DRIVE_ID = "337824880002-bld288fkfmq6rr8jaf9aa7nni9gumsh8.apps.googleusercontent.com";
let driveSecret = "";
try { driveSecret = require("./drive-secret.json").secret || ""; } catch {}
let win = null, ready = false;
const pending = [];   // PDF que llegaron antes de que la app estuviera lista

const pdfArgs = argv => argv.slice(1).filter(a => /\.pdf$/i.test(a) && fs.existsSync(a));
function sendPdf(file) {
  try {
    const data = fs.readFileSync(file);
    const msg = { name: path.basename(file), data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
    if (win && ready) win.webContents.send("abrir-pdf", msg); else pending.push(msg);
  } catch (e) { console.error("No pude leer", file, e); }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  // abrir otro PDF con doble clic cuando la app ya está abierta: llega a la misma ventana
  app.on("second-instance", (_e, argv) => {
    pdfArgs(argv).forEach(sendPdf);
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(() => {
    protocol.handle("app", req => {
      let p = decodeURIComponent(new URL(req.url).pathname);
      if (p.endsWith("/")) p += "index.html";
      const f = path.normalize(path.join(WWW, p));
      if (!f.startsWith(WWW)) return new Response("No", { status: 403 });
      return net.fetch(pathToFileURL(f).toString());
    });
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({
      width: 1280, height: 860, minWidth: 420, minHeight: 560,
      title: "Cuaderno Todo en Uno", backgroundColor: "#FAF6F2",
      icon: path.join(__dirname, "www", "lector", "icons", "icon-512.png"),
      webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
    });
    // los links (traductor, ayuda) se abren en el navegador de la PC
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
    win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://")) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
    // F12 o Ctrl+Mayús+I abre las herramientas de desarrollo (para revisar errores); F5 recarga
    win.webContents.on("before-input-event", (_e, i) => {
      if (i.type !== "keyDown") return;
      if (i.key === "F12" || (i.control && i.shift && i.key.toLowerCase() === "i")) win.webContents.toggleDevTools();
      if (i.key === "F5") win.webContents.reload();
    });
    win.loadURL("app://cuaderno/lector/index.html");
    pdfArgs(process.argv).forEach(sendPdf);
  });
  let drive = null;
  const conDrive = () => drive ||= crearDrive({ clientId: DRIVE_ID, clientSecret: driveSecret, archivo: path.join(app.getPath("userData"), "drive.bin"), safeStorage, abrir: url => shell.openExternal(url) });
  ipcMain.on("drive-disponible", e => { e.returnValue = conDrive().disponible(); });
  ipcMain.handle("drive-token", (_e, o) => conDrive().token(o));
  ipcMain.handle("drive-olvidar", () => conDrive().olvidar());
  ipcMain.on("listo", () => { ready = true; while (pending.length) win.webContents.send("abrir-pdf", pending.shift()); });
  app.on("window-all-closed", () => app.quit());
}
