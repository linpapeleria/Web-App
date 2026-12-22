package com.linpapeleria.cuaderno;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/* Guarda en el celu un archivo que la página dejó en la caché de la app:
   los videos en la galería (Películas/Cuaderno), las imágenes en Imágenes/Cuaderno
   y lo demás en Descargas/Cuaderno. No pide permisos (Android 10 o más nuevo). */
@CapacitorPlugin(name = "Guardar")
public class Guardar extends Plugin {

    @PluginMethod
    public void guardar(PluginCall call) {
        String path = call.getString("path");
        String name = call.getString("name", "archivo");
        String mime = call.getString("mime", "application/octet-stream");
        if (path == null || path.contains("..")) { call.reject("sin archivo"); return; }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) { call.reject("viejo"); return; }
        File src = new File(getContext().getCacheDir(), path);
        if (!src.isFile()) { call.reject("sin archivo"); return; }
        new Thread(() -> {
            try {
                Uri coleccion;
                String carpeta, lugar;
                if (mime.startsWith("video/")) {
                    coleccion = MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    carpeta = Environment.DIRECTORY_MOVIES + "/Cuaderno"; lugar = "galeria";
                } else if (mime.startsWith("image/")) {
                    coleccion = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    carpeta = Environment.DIRECTORY_PICTURES + "/Cuaderno"; lugar = "galeria";
                } else {
                    coleccion = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    carpeta = Environment.DIRECTORY_DOWNLOADS + "/Cuaderno"; lugar = "descargas";
                }
                ContentResolver cr = getContext().getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, carpeta);
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri uri = cr.insert(coleccion, v);
                if (uri == null) throw new Exception("no se pudo crear");
                try (InputStream in = new FileInputStream(src); OutputStream os = cr.openOutputStream(uri)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                }
                ContentValues fin = new ContentValues();
                fin.put(MediaStore.MediaColumns.IS_PENDING, 0);
                cr.update(uri, fin, null, null);
                src.delete();
                JSObject r = new JSObject();
                r.put("lugar", lugar);
                r.put("carpeta", carpeta);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "error" : e.getMessage());
            }
        }).start();
    }
}
