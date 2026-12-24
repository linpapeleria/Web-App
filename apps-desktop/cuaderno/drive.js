// Inicio de sesión con Google para el .exe: se abre el navegador de la PC y Google vuelve a una dirección
// local (127.0.0.1) con un código, protegido con PKCE. El permiso de larga duración queda cifrado en la PC
// (safeStorage de Windows) y solo sirve para drive.file: los archivos que crea la propia app.
const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");

const SCOPE = "https://www.googleapis.com/auth/drive.file";
const b64 = buf => buf.toString("base64url");

module.exports = function drive({ clientId, clientSecret, archivo, safeStorage, abrir, fetch: pedir = fetch, espera = 5 * 60 * 1000 }) {
  const disponible = () => !!(clientId && clientSecret && safeStorage.isEncryptionAvailable());
  let cancelar = null;

  const guardar = refresh => fs.writeFileSync(archivo, safeStorage.encryptString(refresh));
  const leer = () => { try { return safeStorage.decryptString(fs.readFileSync(archivo)); } catch { return null; } };
  const borrar = () => { try { fs.unlinkSync(archivo); } catch {} };

  async function canje(datos) {
    const r = await pedir("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...datos }).toString(),
    });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error_description || j.error || "Google no dejó entrar"), { codigo: j.error });
    return j;
  }

  function conNavegador() {
    cancelar?.();
    return new Promise((resolve, reject) => {
      const verifier = b64(crypto.randomBytes(48)), state = b64(crypto.randomBytes(16));
      let redirect = "", reloj = null;
      const terminar = (fn, valor) => { clearTimeout(reloj); cancelar = null; server.close(); server.closeAllConnections?.(); fn(valor); };
      const server = http.createServer(async (req, res) => {
        const u = new URL(req.url, redirect);
        if (u.searchParams.get("state") !== state) { res.writeHead(404); res.end(); return; }
        const contestar = texto => {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", Connection: "close" });
          res.end(`<!DOCTYPE html><meta charset="utf-8"><body style="font-family:sans-serif;text-align:center;padding:60px 20px;background:#FAF6F2;color:#6B4D84"><h2>${texto}</h2>`);
        };
        try {
          const code = u.searchParams.get("code");
          if (!code) throw new Error("No se dio el permiso.");
          const j = await canje({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect });
          if (!(j.scope || "").split(" ").includes(SCOPE)) throw new Error("Falta tildar el permiso de Google Drive. Sin ese permiso no puedo guardar tus cuadernos.");
          if (j.refresh_token) guardar(j.refresh_token);
          contestar("¡Listo! Ya puedes volver al Cuaderno.");
          res.on("finish", () => terminar(resolve, j));
        } catch (e) {
          contestar("No se pudo entrar. Vuelve al Cuaderno e inténtalo de nuevo.");
          res.on("finish", () => terminar(reject, e));
        }
      });
      server.on("error", e => terminar(reject, e));
      server.listen(0, "127.0.0.1", () => {
        redirect = `http://127.0.0.1:${server.address().port}`;
        cancelar = () => terminar(reject, new Error("Se canceló el inicio de sesión."));
        reloj = setTimeout(() => terminar(reject, new Error("Se cerró la ventana de Google antes de terminar.")), espera);
        abrir("https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
          client_id: clientId, redirect_uri: redirect, response_type: "code", scope: SCOPE, state,
          code_challenge: b64(crypto.createHash("sha256").update(verifier).digest()), code_challenge_method: "S256",
          access_type: "offline", prompt: "consent",
        }));
      });
    });
  }

  /** { token, expiresIn } o { error, code: "AUTH" si hace falta que la persona toque el botón } */
  async function token({ interactive } = {}) {
    try {
      const refresh = leer();
      if (refresh) {
        try {
          const j = await canje({ grant_type: "refresh_token", refresh_token: refresh });
          return { token: j.access_token, expiresIn: j.expires_in };
        } catch (e) {
          if (e.codigo !== "invalid_grant") throw e;
          borrar(); // se quitó el permiso desde la cuenta de Google
        }
      }
      if (!interactive) return { code: "AUTH", error: "Hay que volver a entrar con Google" };
      const j = await conNavegador();
      return { token: j.access_token, expiresIn: j.expires_in };
    } catch (e) {
      return { error: e.message };
    }
  }

  /** Al dejar de sincronizar: quita el permiso en Google y borra lo guardado en la PC. */
  async function olvidar() {
    const refresh = leer();
    borrar();
    if (refresh) {
      try { await pedir("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(refresh), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" } }); } catch {}
    }
  }

  return { disponible, token, olvidar };
};
