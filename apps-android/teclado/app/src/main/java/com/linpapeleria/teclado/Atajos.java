package com.linpapeleria.teclado;

import android.content.Context;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** Atajos de texto: escribís "lpd" y te sugiere "Lin Papelería Digital". */
class Atajos {

    private static File archivo(Context c) { return new File(c.getFilesDir(), "atajos.txt"); }

    static synchronized Map<String, String> leer(Context c) {
        Map<String, String> m = new LinkedHashMap<>();
        File f = archivo(c);
        if (!f.exists()) return m;
        try (BufferedReader r = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
            String l;
            while ((l = r.readLine()) != null) {
                int tab = l.indexOf('\t');
                if (tab <= 0) continue;
                m.put(l.substring(0, tab), l.substring(tab + 1).replace("\\n", "\n"));
            }
        } catch (Exception ignored) {}
        return m;
    }

    static synchronized void guardar(Context c, Map<String, String> m) {
        try (Writer w = new OutputStreamWriter(new FileOutputStream(archivo(c)), StandardCharsets.UTF_8)) {
            for (Map.Entry<String, String> e : m.entrySet()) {
                w.write(e.getKey() + "\t" + e.getValue().replace("\n", "\\n") + "\n");
            }
        } catch (Exception ignored) {}
    }

    static String limpiarAtajo(String s) {
        return s == null ? "" : s.replaceAll("[^\\p{L}]", "");
    }

    static void agregar(Context c, String atajo, String texto) {
        atajo = limpiarAtajo(atajo);
        if (atajo.isEmpty() || texto == null || texto.trim().isEmpty()) return;
        Map<String, String> m = leer(c);
        m.put(atajo, texto.trim().replace("\t", " "));
        guardar(c, m);
    }

    static void quitar(Context c, String atajo) {
        Map<String, String> m = leer(c);
        if (m.remove(atajo) != null) guardar(c, m);
    }

    /** El texto del atajo que coincide con la palabra (sin importar mayúsculas), o null. */
    static String buscar(Map<String, String> m, String palabra) {
        if (palabra == null || palabra.isEmpty()) return null;
        String p = palabra.toLowerCase(Locale.ROOT);
        for (Map.Entry<String, String> e : m.entrySet()) {
            if (e.getKey().toLowerCase(Locale.ROOT).equals(p)) return e.getValue();
        }
        return null;
    }
}
