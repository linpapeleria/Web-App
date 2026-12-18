package com.linpapeleria.teclado;

import android.content.Context;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Busca emojis por nombre, en español e inglés (nombres de Unicode CLDR). */
class EmojiBuscador {

    private static EmojiBuscador instancia;
    private final List<String> emojis = new ArrayList<>();
    private final List<String[]> nombres = new ArrayList<>();

    static synchronized EmojiBuscador de(Context c) {
        if (instancia == null) instancia = new EmojiBuscador(c.getApplicationContext());
        return instancia;
    }

    private EmojiBuscador(Context c) {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getAssets().open("emoji_nombres.txt"), StandardCharsets.UTF_8))) {
            String l;
            while ((l = r.readLine()) != null) {
                int tab = l.indexOf('\t');
                if (tab <= 0 || emojis.contains(l.substring(0, tab))) continue;
                emojis.add(l.substring(0, tab));
                nombres.add(l.substring(tab + 1).split("\\|"));
            }
        } catch (Exception ignored) {}
    }

    static String plegar(String s) {
        String n = Normalizer.normalize(s.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        return n.replaceAll("\\p{M}", "").trim();
    }

    /** Emojis cuyo nombre empieza con lo buscado (o alguna palabra del nombre). El nombre principal pesa más. */
    List<String> buscar(String consulta, int max) {
        String q = plegar(consulta);
        List<List<String>> niveles = new ArrayList<>();
        for (int i = 0; i < 5; i++) niveles.add(new ArrayList<>());
        if (q.isEmpty()) return niveles.get(0);
        for (int i = 0; i < emojis.size(); i++) {
            String[] ns = nombres.get(i);
            int nivel = 0;
            if (ns.length > 0 && ns[0].startsWith(q)) nivel = 4;
            else {
                for (String n : ns) {
                    if (n.equals(q)) { nivel = 3; break; }
                    if (n.startsWith(q)) nivel = Math.max(nivel, 2);
                    else if (n.contains(" " + q)) nivel = Math.max(nivel, 1);
                }
            }
            if (nivel > 0) niveles.get(nivel).add(emojis.get(i));
        }
        List<String> res = new ArrayList<>();
        for (int n = 4; n >= 1 && res.size() < max; n--) res.addAll(niveles.get(n));
        return res.size() > max ? new ArrayList<>(res.subList(0, max)) : res;
    }

    /** El emoji que corresponde justo a esta palabra, o null (para sugerirlo mientras escribís). */
    String exacto(String palabra) {
        String q = plegar(palabra);
        if (q.length() < 3) return null;
        String otro = null;
        for (int i = 0; i < emojis.size(); i++) {
            String[] n = nombres.get(i);
            if (n.length > 0 && n[0].equals(q)) return emojis.get(i);
            if (otro == null) for (String x : n) if (x.equals(q)) { otro = emojis.get(i); break; }
        }
        return otro;
    }
}
