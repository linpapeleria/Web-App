package com.linpapeleria.teclado;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Comparte las imágenes de frases con la app donde estás escribiendo. Solo lectura. */
public class ImagenProvider extends ContentProvider {
    static final String AUTORIDAD = "com.linpapeleria.teclado.imagenes";

    static File carpeta(android.content.Context c) {
        File f = new File(c.getCacheDir(), "frases");
        if (!f.exists()) f.mkdirs();
        return f;
    }

    static Uri uriDe(File f) {
        return Uri.parse("content://" + AUTORIDAD + "/" + f.getName());
    }

    private File archivo(Uri uri) throws FileNotFoundException {
        String n = uri.getLastPathSegment();
        if (n == null || n.contains("/") || n.contains("..") || !(n.endsWith(".png") || n.endsWith(".jpg") || n.endsWith(".gif") || n.endsWith(".webp"))) throw new FileNotFoundException();
        File f = new File(carpeta(getContext()), n);
        if (!f.exists()) throw new FileNotFoundException();
        return f;
    }

    @Override public boolean onCreate() { return true; }

    @Override public String getType(Uri uri) {
        String n = uri.getLastPathSegment();
        if (n == null) return "image/png";
        return BuscadorImagenes.mime(n.substring(n.lastIndexOf('.') + 1));
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (mode != null && mode.contains("w")) throw new SecurityException("solo lectura");
        return ParcelFileDescriptor.open(archivo(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] proj, String sel, String[] args, String orden) {
        File f;
        try { f = archivo(uri); } catch (FileNotFoundException e) { return null; }
        MatrixCursor c = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        c.addRow(new Object[]{f.getName(), f.length()});
        return c;
    }

    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
