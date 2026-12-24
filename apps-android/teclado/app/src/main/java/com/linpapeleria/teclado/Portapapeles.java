package com.linpapeleria.teclado;

import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Historial de lo que copiás. Lo no fijado se borra solo después de una hora. */
final class Portapapeles {
    private Portapapeles() {}

    static final class Item {
        final String texto;
        final long hora;
        boolean fijado;

        Item(String texto, long hora, boolean fijado) {
            this.texto = texto;
            this.hora = hora;
            this.fijado = fijado;
        }
    }

    private static final String CLAVE = "portapapeles";
    private static final long UNA_HORA = 60L * 60 * 1000;
    private static final int MAXIMO = 20;

    static List<Item> lista(SharedPreferences p) {
        List<Item> out = new ArrayList<>();
        long ahora = System.currentTimeMillis();
        try {
            JSONArray a = new JSONArray(p.getString(CLAVE, "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Item it = new Item(o.getString("t"), o.getLong("h"), o.optBoolean("f"));
                if (it.fijado || ahora - it.hora < UNA_HORA) out.add(it);
            }
        } catch (Exception ignored) {}
        return out;
    }

    static void guardar(SharedPreferences p, List<Item> items) {
        JSONArray a = new JSONArray();
        try {
            for (Item it : items) {
                JSONObject o = new JSONObject();
                o.put("t", it.texto);
                o.put("h", it.hora);
                o.put("f", it.fijado);
                a.put(o);
            }
        } catch (Exception ignored) {}
        p.edit().putString(CLAVE, a.toString()).apply();
    }

    static void agregar(SharedPreferences p, String texto) {
        if (texto == null) return;
        if (texto.trim().isEmpty() || texto.length() > 5000) return;
        List<Item> items = lista(p);
        boolean fijado = false;
        for (int i = items.size() - 1; i >= 0; i--) {
            if (items.get(i).texto.equals(texto)) { fijado = items.get(i).fijado; items.remove(i); }
        }
        items.add(0, new Item(texto, System.currentTimeMillis(), fijado));
        while (items.size() > MAXIMO) {
            int quitar = -1;
            for (int i = items.size() - 1; i >= 0; i--) if (!items.get(i).fijado) { quitar = i; break; }
            if (quitar < 0) break;
            items.remove(quitar);
        }
        guardar(p, items);
    }
}
