package com.linpapeleria.teclado;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * Diccionario de español e inglés para sugerencias y corrector, más las palabras propias.
 * Listas de palabras: FrequencyWords de Hermit Dave (CC BY-SA 4.0).
 */
final class Diccionario {

    private static Diccionario instancia;

    static synchronized Diccionario de(Context c) {
        if (instancia == null) {
            instancia = new Diccionario(c.getApplicationContext());
            instancia.cargarEnSegundoPlano();
        }
        return instancia;
    }

    private final Context ctx;
    private volatile boolean listo;

    // palabra (minúscula, con tildes) -> puntaje
    private final Map<String, Integer> puntaje = new HashMap<>();
    // forma sin tildes -> mejor palabra con esa forma
    private final Map<String, String> porForma = new HashMap<>();
    // formas sin tildes ordenadas, para buscar por comienzo
    private String[] formas = new String[0];
    private final Set<String> propias = new TreeSet<>();

    private static final int PUNTAJE_PROPIA = 900000;

    private Diccionario(Context c) { ctx = c; }

    boolean listo() { return listo; }

    private void cargarEnSegundoPlano() {
        new Thread(() -> {
            try {
                Map<String, Integer> p = new HashMap<>();
                leer("dicc_es.txt", p);
                leer("dicc_en.txt", p);
                synchronized (this) {
                    puntaje.putAll(p);
                    leerPropias();
                    reindexar();
                }
                listo = true;
            } catch (Exception ignored) {}
        }, "diccionario").start();
    }

    private void leer(String asset, Map<String, Integer> p) throws Exception {
        try (InputStream in = ctx.getAssets().open(asset);
             BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            String linea;
            int rango = 0;
            while ((linea = r.readLine()) != null) {
                int t = linea.indexOf('\t');
                if (t <= 0) continue;
                String w = linea.substring(0, t);
                // puntaje por posición en la lista, así los dos idiomas pesan parecido
                int s = (int) (1_000_000L / (rango + 60));
                rango++;
                Integer viejo = p.get(w);
                if (viejo == null || viejo < s) p.put(w, s);
            }
        }
    }

    private File archivoPropias() { return new File(ctx.getFilesDir(), "diccionario_personal.txt"); }

    private void leerPropias() {
        propias.clear();
        File f = archivoPropias();
        if (!f.exists()) return;
        try (BufferedReader r = new BufferedReader(new InputStreamReader(new java.io.FileInputStream(f), StandardCharsets.UTF_8))) {
            String l;
            while ((l = r.readLine()) != null) {
                l = l.trim();
                if (!l.isEmpty()) propias.add(l);
            }
        } catch (Exception ignored) {}
    }

    private void guardarPropias() {
        try (Writer w = new OutputStreamWriter(new FileOutputStream(archivoPropias()), StandardCharsets.UTF_8)) {
            for (String p : propias) w.write(p + "\n");
        } catch (Exception ignored) {}
    }

    private void reindexar() {
        porForma.clear();
        Map<String, Integer> todo = new HashMap<>(puntaje);
        for (String p : propias) todo.put(p, PUNTAJE_PROPIA);
        for (Map.Entry<String, Integer> e : todo.entrySet()) {
            String forma = forma(e.getKey());
            String actual = porForma.get(forma);
            if (actual == null || puntajeDe(todo, actual) < e.getValue()) porForma.put(forma, e.getKey());
        }
        String[] fs = porForma.keySet().toArray(new String[0]);
        Arrays.sort(fs);
        formas = fs;
    }

    private static int puntajeDe(Map<String, Integer> m, String w) {
        Integer v = m.get(w);
        return v == null ? 0 : v;
    }

    private int puntaje(String w) {
        if (propias.contains(w) || propias.contains(w.toLowerCase(Locale.ROOT))) return PUNTAJE_PROPIA;
        Integer v = puntaje.get(w);
        return v == null ? 0 : v;
    }

    /** Sin tildes ni diéresis, en minúscula. La ñ queda como n para encontrar "espanol". */
    static String forma(String w) {
        String n = Normalizer.normalize(w.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        StringBuilder sb = new StringBuilder(n.length());
        for (int i = 0; i < n.length(); i++) {
            char c = n.charAt(i);
            if (Character.getType(c) != Character.NON_SPACING_MARK) sb.append(c);
        }
        return sb.toString();
    }

    synchronized boolean conoce(String palabra) {
        String l = palabra.toLowerCase(Locale.ROOT);
        return puntaje.containsKey(l) || propias.contains(palabra) || propias.contains(l);
    }

    // ---------- Palabras propias ----------

    synchronized List<String> propias() { return new ArrayList<>(propias); }

    synchronized boolean esPropia(String w) { return propias.contains(w) || propias.contains(w.toLowerCase(Locale.ROOT)); }

    synchronized void agregar(String w) {
        w = w.trim();
        if (w.isEmpty() || w.length() > 40) return;
        if (propias.add(w)) { guardarPropias(); reindexar(); }
    }

    /** Suma varias de una vez (al cargar una copia). Devuelve cuántas eran nuevas. */
    synchronized int agregarVarias(List<String> ws) {
        int n = 0;
        for (String w : ws) {
            w = w.trim();
            if (w.isEmpty() || w.length() > 40) continue;
            if (propias.add(w)) n++;
        }
        if (n > 0) { guardarPropias(); reindexar(); }
        return n;
    }

    synchronized void quitar(String w) {
        boolean cambio = propias.remove(w) | propias.remove(w.toLowerCase(Locale.ROOT));
        if (cambio) { guardarPropias(); reindexar(); }
    }

    synchronized void recargarPropias() {
        if (!listo) return;
        leerPropias();
        reindexar();
    }

    /** Cuenta una palabra que el diccionario no conoce; a la segunda vez la aprende. */
    void contar(String w, SharedPreferences prefs) {
        if (w.length() < 2 || w.length() > 30 || conoce(w)) return;
        String clave = "aprender_" + w.toLowerCase(Locale.ROOT);
        int n = prefs.getInt(clave, 0) + 1;
        if (n >= 2) {
            prefs.edit().remove(clave).apply();
            agregar(w);
        } else {
            prefs.edit().putInt(clave, n).apply();
        }
    }

    // ---------- Sugerencias y corrector ----------

    private static final String LETRAS = "abcdefghijklmnopqrstuvwxyz'";

    /** Palabras a una letra de distancia (sin tildes): faltante, sobrante, cambiada o dos invertidas. */
    private void cercanas(String f, Set<String> out) {
        int n = f.length();
        for (int i = 0; i < n; i++) {
            String a = f.substring(0, i) + f.substring(i + 1);
            if (porForma.containsKey(a)) out.add(porForma.get(a));
        }
        for (int i = 0; i < n - 1; i++) {
            String a = f.substring(0, i) + f.charAt(i + 1) + f.charAt(i) + f.substring(i + 2);
            if (porForma.containsKey(a)) out.add(porForma.get(a));
        }
        for (int i = 0; i < n; i++) {
            for (int k = 0; k < LETRAS.length(); k++) {
                char c = LETRAS.charAt(k);
                if (c == f.charAt(i)) continue;
                String a = f.substring(0, i) + c + f.substring(i + 1);
                if (porForma.containsKey(a)) out.add(porForma.get(a));
            }
        }
        for (int i = 0; i <= n; i++) {
            for (int k = 0; k < LETRAS.length(); k++) {
                String a = f.substring(0, i) + LETRAS.charAt(k) + f.substring(i);
                if (porForma.containsKey(a)) out.add(porForma.get(a));
            }
        }
    }

    /** Hasta 3 sugerencias para la palabra que se está escribiendo. */
    synchronized List<String> sugerir(String escrita) {
        List<String> res = new ArrayList<>();
        if (!listo || escrita.isEmpty()) return res;
        String f = forma(escrita);

        // 1) misma palabra con tildes bien puestas
        String exacta = porForma.get(f);

        // 2) palabras que empiezan así, las más usadas
        List<String> completas = new ArrayList<>();
        int i = Arrays.binarySearch(formas, f);
        if (i < 0) i = -i - 1;
        List<String> rango = new ArrayList<>();
        for (int k = i; k < formas.length && k < i + 6000 && formas[k].startsWith(f); k++) rango.add(porForma.get(formas[k]));
        Collections.sort(rango, (a, b) -> Integer.compare(puntaje(b), puntaje(a)));
        for (String w : rango) { if (completas.size() >= 4) break; completas.add(w); }

        // 3) correcciones de una letra
        List<String> correcciones = new ArrayList<>();
        if (f.length() >= 2 && (exacta == null || f.length() >= 3)) {
            Set<String> c = new LinkedHashSet<>();
            cercanas(f, c);
            correcciones.addAll(c);
            Collections.sort(correcciones, (a, b) -> Integer.compare(puntaje(b), puntaje(a)));
        }

        LinkedHashSet<String> orden = new LinkedHashSet<>();
        if (exacta != null) orden.add(exacta);
        // si lo escrito no existe, primero la corrección más usada
        if (exacta == null && !correcciones.isEmpty()) orden.add(correcciones.get(0));
        for (String w : completas) { if (orden.size() >= 3) break; orden.add(w); }
        for (String w : correcciones) { if (orden.size() >= 3) break; orden.add(w); }
        for (String w : orden) res.add(conMayusculas(w, escrita));
        return res;
    }

    /** La corrección para cuando se termina una palabra, o null si no hay que tocarla. */
    synchronized String corregir(String escrita) {
        if (!listo || escrita.length() < 2) return null;
        String f = forma(escrita);
        String exacta = porForma.get(f);
        if (conoce(escrita)) {
            // existe, pero casi siempre se escribe con tilde (dia -> día)
            String l = escrita.toLowerCase(Locale.ROOT);
            if (exacta != null && !exacta.equals(l) && !esPropia(escrita)
                    && puntaje(exacta) > 8 * Math.max(1, puntaje(l))) return conMayusculas(exacta, escrita);
            return null;
        }
        if (exacta != null) return conMayusculas(exacta, escrita);
        // con mayúscula inicial puede ser un nombre: solo se le corrigen las tildes
        boolean mayuscula = Character.isUpperCase(escrita.codePointAt(0))
                && !escrita.equals(escrita.toUpperCase(Locale.ROOT));
        if (f.length() < 3 || mayuscula) return null;
        Set<String> c = new LinkedHashSet<>();
        cercanas(f, c);
        String mejor = null;
        int mp = 0;
        for (String w : c) {
            int p = puntaje(w);
            if (p > mp) { mp = p; mejor = w; }
        }
        // solo palabras bastante usadas, para no cambiar nombres o palabras raras
        if (mejor == null || mp < 150) return null;
        return conMayusculas(mejor, escrita);
    }

    /** Copia las mayúsculas de lo escrito: "Hola" o "HOLA". */
    static String conMayusculas(String w, String escrita) {
        if (propiaConMayus(w)) return w;
        if (escrita.length() > 1 && escrita.equals(escrita.toUpperCase(Locale.ROOT)) && !escrita.equals(escrita.toLowerCase(Locale.ROOT)))
            return w.toUpperCase(Locale.ROOT);
        if (!escrita.isEmpty() && Character.isUpperCase(escrita.codePointAt(0)))
            return w.substring(0, 1).toUpperCase(Locale.ROOT) + w.substring(1);
        return w;
    }

    private static boolean propiaConMayus(String w) {
        return !w.equals(w.toLowerCase(Locale.ROOT));
    }
}
