package com.linpapeleria.teclado;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Busca imágenes libres en Openverse (fotos e ilustraciones de Flickr, Wikimedia y otros sitios). */
class BuscadorImagenes {

    static class Resultado {
        String miniatura, original, tipo, titulo;
    }

    private static final int TOPE = 12 * 1024 * 1024;

    static List<Resultado> buscar(String q) throws Exception {
        String url = "https://api.openverse.org/v1/images/?page_size=30&mature=false&q=" + Uri.encode(q);
        JSONObject j = new JSONObject(new String(bajar(url, 2 * 1024 * 1024), "UTF-8"));
        JSONArray res = j.optJSONArray("results");
        List<Resultado> lista = new ArrayList<>();
        if (res == null) return lista;
        for (int i = 0; i < res.length(); i++) {
            JSONObject o = res.getJSONObject(i);
            Resultado r = new Resultado();
            r.original = o.optString("url", "");
            r.miniatura = o.optString("thumbnail", r.original);
            r.titulo = o.optString("title", "");
            String ft = o.optString("filetype", "").toLowerCase(Locale.ROOT);
            if (ft.isEmpty()) {
                String u = r.original.toLowerCase(Locale.ROOT);
                ft = u.endsWith(".png") ? "png" : u.endsWith(".gif") ? "gif" : u.endsWith(".webp") ? "webp" : "jpg";
            }
            r.tipo = ft.equals("png") ? "png" : ft.equals("gif") ? "gif" : ft.equals("webp") ? "webp" : "jpg";
            if (!r.original.startsWith("https://") && !r.original.startsWith("http://")) continue;
            lista.add(r);
        }
        return lista;
    }

    static byte[] bajar(String url, int tope) throws Exception {
        HttpURLConnection c = null;
        for (int saltos = 0; saltos < 5; saltos++) {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("User-Agent", "TecladoTodoEnUno/1.0 (Android)");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("redir");
                url = new URL(new URL(url), loc).toString();
                if (!url.startsWith("https://") && !url.startsWith("http://")) throw new Exception("redir");
                continue;
            }
            if (code != 200) { c.disconnect(); throw new Exception("http " + code); }
            break;
        }
        try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n, total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > tope) throw new Exception("grande");
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    static Bitmap miniatura(String url) {
        try {
            byte[] b = bajar(url, 4 * 1024 * 1024);
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(b, 0, b.length, o);
            int escala = 1;
            while (o.outWidth / escala > 360 || o.outHeight / escala > 360) escala *= 2;
            BitmapFactory.Options o2 = new BitmapFactory.Options();
            o2.inSampleSize = escala;
            return BitmapFactory.decodeByteArray(b, 0, b.length, o2);
        } catch (Exception e) {
            return null;
        }
    }

    /** Baja la imagen entera (o la miniatura si la grande no se puede) a un archivo para mandarla. */
    static File guardar(File carpeta, Resultado r) throws Exception {
        byte[] b;
        String tipo = r.tipo;
        try {
            b = bajar(r.original, TOPE);
        } catch (Exception e) {
            b = bajar(r.miniatura, TOPE);
            tipo = "jpg";
        }
        File f = new File(carpeta, "imagen-" + System.currentTimeMillis() + "." + tipo);
        try (FileOutputStream out = new FileOutputStream(f)) { out.write(b); }
        return f;
    }

    static String mime(String ext) {
        switch (ext) {
            case "png": return "image/png";
            case "gif": return "image/gif";
            case "webp": return "image/webp";
            default: return "image/jpeg";
        }
    }
}
