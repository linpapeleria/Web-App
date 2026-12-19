// Subtítulos: corta el guion y lo acomoda según las pausas de la voz (sin IA).

/** Partes de hasta n palabras, sin cruzar el final de una frase. */
export function trozos(texto, n = 5) {
  const res = [];
  const re = /[^.?!…]+[.?!…]*["”»)]?/g;
  let m;
  while ((m = re.exec(texto))) {
    const pal = [...m[0].matchAll(/\S+/g)];
    if (!pal.length) continue;
    // primero cortar en las comas, después juntar lo que quedó muy corto
    const grupos = [[]];
    pal.forEach((w, i) => { grupos[grupos.length - 1].push(w); if (/[,;:]$/.test(w[0]) && i < pal.length - 1) grupos.push([]); });
    const juntos = [];
    for (const g of grupos) {
      const ult = juntos[juntos.length - 1];
      if (ult && (g.length <= 2 || ult.length <= 2) && ult.length + g.length <= n) ult.push(...g); else juntos.push([...g]);
    }
    for (const g0 of juntos) {
      // repartir parejo: 11 palabras con n=5 quedan 4+4+3, no 5+5+1
      const partes = Math.ceil(g0.length / n), tam = Math.ceil(g0.length / partes);
      for (let i = 0; i < g0.length; i += tam) {
        const g = g0.slice(i, i + tam);
        res.push({ texto: g.map(w => w[0]).join(" "), a: m.index + g[0].index, b: m.index + g[g.length - 1].index + g[g.length - 1][0].length });
      }
    }
  }
  return res;
}

/** Pausas de una voz: [inicio, fin] en segundos. */
export function pausas(canal, sr, minDur = 0.18) {
  const paso = Math.round(sr * 0.01);
  const db = [];
  for (let i = 0; i + paso <= canal.length; i += paso) {
    let s = 0; for (let j = i; j < i + paso; j++) s += canal[j] * canal[j];
    db.push(10 * Math.log10(s / paso + 1e-12));
  }
  if (!db.length) return { lista: [], umbral: -35 };
  // umbral según la propia grabación: entre el ruido de fondo y la voz
  const orden = [...db].sort((a, b) => a - b);
  const piso = orden[Math.floor(orden.length * 0.1)], voz = orden[Math.floor(orden.length * 0.8)];
  const umbral = Math.max(-60, Math.min(-28, piso + (voz - piso) * 0.3));
  const lista = []; let ini = -1;
  db.forEach((v, i) => {
    if (v < umbral) { if (ini < 0) ini = i; }
    else if (ini >= 0) { if ((i - ini) * 0.01 >= minDur) lista.push([ini * 0.01, i * 0.01]); ini = -1; }
  });
  if (ini >= 0 && (db.length - ini) * 0.01 >= minDur) lista.push([ini * 0.01, db.length * 0.01]);
  return { lista, umbral };
}

function pesoTexto(texto) {
  // los números se leen largos (1917 = mil novecientos diecisiete)
  const acum = [0];
  for (const ch of texto) acum.push(acum[acum.length - 1] + (/\d/.test(ch) ? 6.5 : /[,;:]/.test(ch) ? 3 : 1));
  return (pos) => acum[Math.max(0, Math.min(pos, texto.length))];
}

/**
 * Devuelve [{ini, fin, texto}] en segundos del audio.
 * canal: Float32Array de la voz, sr: frecuencia, dur: duración de la voz.
 */
export function sincronizar(texto, canal, sr, dur, palabras = 5) {
  texto = texto.replace(/\s+/g, " ").trim();
  const ts = trozos(texto, palabras);
  if (!ts.length) return [];
  const W = pesoTexto(texto), tot = W(texto.length);
  const frases = [...texto.matchAll(/[^.?!…]+[.?!…]*["”»)]?\s*/g)].map(m => [m.index, m.index + m[0].length]);
  let f = (pos) => 0.1 + (dur - 0.2) * W(pos) / tot;
  let cortos = [];
  if (canal) {
    const { lista: sil } = pausas(canal, sr, 0.18);
    cortos = pausas(canal, sr, 0.07).lista;
    const inicio = sil.length && sil[0][0] < 0.05 ? sil[0][1] : 0;
    const final = sil.length && sil[sil.length - 1][1] >= dur - 0.1 ? sil[sil.length - 1][0] : dur;
    const internos = sil.filter(s => s[0] > inicio + 0.3 && s[1] < final - 0.3);
    const n = frases.length, span = final - inicio;
    f = (pos) => inicio + span * W(pos) / tot;
    if (n > 1 && internos.length >= n - 1) {
      // elige n-1 pausas en orden, cerca de donde cae cada fin de frase, prefiriendo las largas
      const esper = []; for (let k = 0; k < n - 1; k++) esper.push(inicio + span * W(frases[k][1]) / tot);
      const m = internos.length, INF = 1e9;
      const cost = Array.from({ length: n - 1 }, () => new Array(m).fill(INF));
      const prev = Array.from({ length: n - 1 }, () => new Array(m).fill(-1));
      const c = (k, j) => { const [a, b] = internos[j]; return Math.abs((a + b) / 2 - esper[k]) - 0.8 * Math.min(b - a, 1); };
      for (let j = 0; j < m; j++) cost[0][j] = c(0, j);
      for (let k = 1; k < n - 1; k++) {
        let mejor = INF, arg = -1;
        for (let j = 0; j < m; j++) {
          if (j > 0 && cost[k - 1][j - 1] < mejor) { mejor = cost[k - 1][j - 1]; arg = j - 1; }
          if (arg >= 0) { cost[k][j] = mejor + c(k, j); prev[k][j] = arg; }
        }
      }
      let j = 0; for (let x = 1; x < m; x++) if (cost[n - 2][x] < cost[n - 2][j]) j = x;
      const sel = []; for (let k = n - 2; k >= 0; k--) { sel.push(j); j = prev[k][j]; }
      const cortes = sel.reverse().map(i => internos[i]);
      const tramos = []; let t0 = inicio;
      for (let i = 0; i < n; i++) { const t1 = i < n - 1 ? cortes[i][0] : final; tramos.push([t0, t1]); t0 = i < n - 1 ? cortes[i][1] : final; }
      f = (pos) => {
        for (let i = 0; i < n; i++) {
          const [a, b] = frases[i], [c0, c1] = tramos[i];
          if (pos >= a && pos < b) return c0 + (c1 - c0) * (W(pos) - W(a)) / Math.max(1, W(b) - W(a));
        }
        return final;
      };
    }
  }
  // acercar cada comienzo a la pausa corta más cercana (dentro de 0,35 s)
  const pegar = (t) => {
    let mejor = t, dist = 0.35;
    for (const [a, b] of cortos) { const d = Math.abs(b - t); if (d < dist) { dist = d; mejor = b; } }
    return mejor;
  };
  const out = ts.map((tr, i) => ({ texto: tr.texto, ini: i === 0 ? f(tr.a) : pegar(f(tr.a)) }));
  for (let i = 0; i < out.length; i++) {
    out[i].fin = i + 1 < out.length ? out[i + 1].ini : Math.min(dur, f(ts[i].b) + 0.4);
    if (out[i].fin - out[i].ini < 0.25) out[i].fin = out[i].ini + 0.25;
  }
  return out;
}

/** Reparte el guion parejo en un tiempo, cuando no hay voz. */
export function repartir(texto, dur, palabras = 5) {
  return sincronizar(texto, null, 48000, dur, palabras);
}

const hms = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${x.toFixed(3).padStart(6, "0").replace(".", ",")}`;
};
export function aSrt(items) {
  return items.map((s, i) => `${i + 1}\n${hms(s.ini)} --> ${hms(s.fin)}\n${s.texto}\n`).join("\n");
}
export function deSrt(txt) {
  const t = (x) => { const [h, m, s] = x.trim().replace(",", ".").split(":"); return +h * 3600 + +m * 60 + parseFloat(s); };
  return txt.replace(/\r/g, "").split(/\n\n+/).map(b => {
    const l = b.trim().split("\n"); const i = l.findIndex(x => x.includes("-->"));
    if (i < 0) return null;
    const [a, z] = l[i].split("-->");
    return { ini: t(a), fin: t(z), texto: l.slice(i + 1).join(" ") };
  }).filter(Boolean);
}
