package com.linpapeleria.teclado;

import android.Manifest;
import android.content.ContentUris;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Size;

import java.util.ArrayList;
import java.util.List;

/** Las últimas capturas de pantalla del celu, para pegarlas desde el portapapeles. */
class Capturas {

    static class Item {
        Uri uri;
        String tipo;
        long id;
    }

    static String[] permisos() {
        if (Build.VERSION.SDK_INT >= 34) return new String[]{Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED};
        if (Build.VERSION.SDK_INT >= 33) return new String[]{Manifest.permission.READ_MEDIA_IMAGES};
        return new String[]{Manifest.permission.READ_EXTERNAL_STORAGE};
    }

    static boolean permitido(Context c) {
        for (String p : permisos()) {
            if (c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) return true;
        }
        return false;
    }

    static List<Item> ultimas(Context c, int max) {
        List<Item> res = new ArrayList<>();
        if (!permitido(c)) return res;
        Uri col = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String campo = Build.VERSION.SDK_INT >= 29 ? MediaStore.Images.Media.RELATIVE_PATH : MediaStore.Images.Media.DATA;
        String[] proy = {MediaStore.Images.Media._ID, MediaStore.Images.Media.MIME_TYPE};
        try (Cursor cur = c.getContentResolver().query(col, proy, campo + " LIKE ?", new String[]{"%Screenshot%"},
                MediaStore.Images.Media.DATE_ADDED + " DESC")) {
            if (cur == null) return res;
            while (cur.moveToNext() && res.size() < max) {
                Item it = new Item();
                it.id = cur.getLong(0);
                it.tipo = cur.getString(1);
                if (it.tipo == null) it.tipo = "image/png";
                it.uri = ContentUris.withAppendedId(col, it.id);
                res.add(it);
            }
        } catch (Exception ignored) {}
        return res;
    }

    static Bitmap miniatura(Context c, Item it) {
        try {
            if (Build.VERSION.SDK_INT >= 29) return c.getContentResolver().loadThumbnail(it.uri, new Size(240, 240), null);
            return MediaStore.Images.Thumbnails.getThumbnail(c.getContentResolver(), it.id, MediaStore.Images.Thumbnails.MINI_KIND, null);
        } catch (Exception e) {
            return null;
        }
    }
}
