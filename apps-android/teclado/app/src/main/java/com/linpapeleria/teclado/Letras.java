package com.linpapeleria.teclado;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Typeface;
import android.net.Uri;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Las letras (.ttf / .otf) que sube la usuaria. Acepta también el .zip tal como baja de dafont. */
final class Letras {
    private Letras() {}

    private static final Map<String, Typeface> CACHE = new HashMap<>();

    static File carpeta(Context c) {
        File f = new File(c.getFilesDir(), "letras");
        if (!f.exists()) f.mkdirs();
        return f;
    }

    static List<File> lista(Context c) {
        File[] fs = carpeta(c).listFiles();
        List<File> out = new ArrayList<>();
        if (fs == null) return out;
        Arrays.sort(fs, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : fs) if (esLetra(f.getName())) out.add(f);
        return out;
    }

    static String nombre(String archivo) {
        String n = archivo;
        int p = n.lastIndexOf('.');
        if (p > 0) n = n.substring(0, p);
        return n.replace('_', ' ').replace('-', ' ').trim();
    }

    static boolean esLetra(String n) {
        String l = n.toLowerCase(Locale.ROOT);
        return l.endsWith(".ttf") || l.endsWith(".otf");
    }

    /** Devuelve la letra o null si no existe o no se puede leer. */
    static Typeface cargar(Context c, String archivo) {
        if (archivo == null || archivo.isEmpty()) return null;
        Typeface t = CACHE.get(archivo);
        if (t != null) return t;
        File f = new File(carpeta(c), archivo);
        if (!f.exists()) return null;
        try {
            t = new Typeface.Builder(f).build();
        } catch (Exception e) {
            t = null;
        }
        if (t != null) CACHE.put(archivo, t);
        return t;
    }

    static void olvidar(String archivo) { CACHE.remove(archivo); }

    /** Nombre de archivo seguro, sin carpetas. */
    private static String limpiar(String n) {
        int p = Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\'));
        if (p >= 0) n = n.substring(p + 1);
        n = n.replaceAll("[^A-Za-z0-9 ._()-]", "_");
        if (n.startsWith(".")) n = "_" + n;
        if (n.length() > 80) n = n.substring(n.length() - 80);
        return n;
    }

    static String nombreDe(ContentResolver cr, Uri uri) {
        String n = null;
        try (Cursor cu = cr.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cu != null && cu.moveToFirst()) n = cu.getString(0);
        } catch (Exception ignored) {}
        if (n == null) n = uri.getLastPathSegment();
        return n == null ? "letra" : n;
    }

    /** Importa un archivo elegido. Devuelve cuántas letras se agregaron. */
    static int importar(Context c, Uri uri) throws IOException {
        ContentResolver cr = c.getContentResolver();
        String nombre = nombreDe(cr, uri);
        String l = nombre.toLowerCase(Locale.ROOT);
        int n = 0;
        if (l.endsWith(".zip")) {
            try (InputStream in = cr.openInputStream(uri); ZipInputStream zip = new ZipInputStream(in)) {
                ZipEntry e;
                while ((e = zip.getNextEntry()) != null) {
                    String en = e.getName();
                    if (e.isDirectory() || en.contains("__MACOSX") || !esLetra(en)) continue;
                    if (guardar(c, zip, limpiar(en))) n++;
                }
            }
        } else {
            try (InputStream in = cr.openInputStream(uri)) {
                String dest = limpiar(nombre);
                if (!esLetra(dest)) dest = dest + ".ttf";
                if (guardar(c, in, dest)) n++;
            }
        }
        return n;
    }

    private static boolean guardar(Context c, InputStream in, String dest) throws IOException {
        File f = new File(carpeta(c), dest);
        File tmp = new File(carpeta(c), dest + ".tmp");
        try (OutputStream out = new FileOutputStream(tmp)) {
            byte[] buf = new byte[16384];
            int r;
            long total = 0;
            while ((r = in.read(buf)) > 0) {
                total += r;
                if (total > 30L * 1024 * 1024) throw new IOException("muy grande");
                out.write(buf, 0, r);
            }
        }
        Typeface t;
        try {
            t = new Typeface.Builder(tmp).build();
        } catch (Exception e) {
            t = null;
        }
        if (t == null) {
            tmp.delete();
            return false;
        }
        if (f.exists()) f.delete();
        olvidar(dest);
        return tmp.renameTo(f);
    }
}
