// Editor Todo en Uno para Windows: la misma app de la web, guardada adentro del programa.
// Se sirve con la dirección app://editor/ para que funcione igual que en el navegador y sin internet.
const { app, BrowserWindow, protocol, net, shell, ipcMain, Menu, session } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const WWW = path.join(__dirname, "www");
let win = null, ready = false;
const pending = [];
const EXT = /\.(mp4|mov|webm|m4v|mkv|png|jpe?g|webp|gif|svg|mp3|wav|m4a|ogg|zip)$/i;
const archivosArgs = argv => argv.slice(1).filter(a => EXT.test(a) && fs.existsSync(a));
function mandar(file) {
  try {
    const data = fs.readFileSync(file);
    const msg = { name: path.basename(file), data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
    if (win && ready) win.webContents.send("abrir-archivo", msg); else pending.push(msg);
  } catch (e) { console.error("No pude leer", file, e); }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (_e, argv) => {
    archivosArgs(argv).forEach(mandar);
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
    // cámara y micrófono para grabar con el teleprompter
    session.defaultSession.setPermissionRequestHandler((_wc, permiso, ok) => ok(["media", "clipboard-read", "clipboard-sanitized-write", "fullscreen"].includes(permiso)));
    Menu.setApplicationMenu(null);
    win = new BrowserWindow({
      width: 1440, height: 900, minWidth: 420, minHeight: 600,
      title: "Editor Todo en Uno", backgroundColor: "#FAF6F2",
      icon: path.join(__dirname, "www", "editor", "icons", "icono-512.png"),
      webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
    });
    // los botones de Gemini, Adobe Podcast, Reddit y el navegador se abren en el navegador de la PC
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
    win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://")) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
    win.webContents.on("before-input-event", (_e, i) => {
      if (i.type !== "keyDown") return;
      if (i.key === "F12" || (i.control && i.shift && i.key.toLowerCase() === "i")) win.webContents.toggleDevTools();
      if (i.key === "F5") win.webContents.reload();
      if (i.key === "F11") win.setFullScreen(!win.isFullScreen());
    });
    win.loadURL("app://editor/editor/index.html");
    archivosArgs(process.argv).forEach(mandar);
  });
  ipcMain.on("listo", () => { ready = true; while (pending.length) win.webContents.send("abrir-archivo", pending.shift()); });
  app.on("window-all-closed", () => app.quit());
}
