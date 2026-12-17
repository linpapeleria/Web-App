// Corre las operaciones de páginas (pdf-lib) fuera del hilo principal, para que la app no se congele.
import * as ops from "./pages.js";

self.onmessage = async ({ data }) => {
  const { id, op, args } = data;
  try {
    let result = await ops[op](...args);
    let bytes = result instanceof Uint8Array ? result : result.bytes;
    const extra = result instanceof Uint8Array ? {} : { count: result.count, info: result.info };
    self.postMessage({ id, ok: true, bytes, ...extra }, [bytes.buffer]);
  } catch (e) {
    self.postMessage({ id, ok: false, error: e?.message || String(e) });
  }
};
