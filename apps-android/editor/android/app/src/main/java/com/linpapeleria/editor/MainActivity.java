package com.linpapeleria.editor;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        Intent it = getIntent();
        boolean deNuevo = savedInstanceState != null
            || (it != null && (it.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0);
        if (!deNuevo) recibir(it);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) recibir(intent);
    }

    /* Lo que otra app comparte con el editor: un link (por ejemplo de MercadoLibre) o fotos, videos y audios.
       Se deja en la caché de la app y se le avisa a la página con el evento "compartido". */
    private void recibir(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;
        final String texto = intent.getStringExtra(Intent.EXTRA_TEXT);
        final ArrayList<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else {
            ArrayList<Uri> l = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) uris.addAll(l);
        }
        intent.setAction(Intent.ACTION_MAIN);
        new Thread(() -> {
            try {
                File dir = new File(getCacheDir(), "compartido");
                dir.mkdirs();
                JSONArray archivos = new JSONArray();
                int i = 0;
                for (Uri u : uris) {
                    String nombre = nombre(u, i);
                    String tipo = getContentResolver().getType(u);
                    File out = new File(dir, "archivo-" + System.currentTimeMillis() + "-" + (i++));
                    try (InputStream in = getContentResolver().openInputStream(u); OutputStream os = new FileOutputStream(out)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                    }
                    JSONObject a = new JSONObject();
                    a.put("path", "compartido/" + out.getName());
                    a.put("nombre", nombre);
                    a.put("tipo", tipo == null ? "" : tipo);
                    archivos.put(a);
                }
                JSONObject j = new JSONObject();
                j.put("texto", texto == null ? "" : texto);
                j.put("archivos", archivos);
                try (Writer w = new OutputStreamWriter(new FileOutputStream(new File(dir, "pendiente.json")), "UTF-8")) {
                    w.write(j.toString());
                }
                runOnUiThread(() -> {
                    if (getBridge() != null) getBridge().triggerWindowJSEvent("compartido");
                });
            } catch (Exception e) {
                e.printStackTrace();
            }
        }).start();
    }

    private String nombre(Uri u, int i) {
        String n = null;
        try (Cursor c = getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) n = c.getString(0);
        } catch (Exception e) {
            // sin nombre: se usa el de la dirección
        }
        if (n == null) n = u.getLastPathSegment();
        if (n == null || n.isEmpty()) n = "archivo-" + i;
        return n;
    }
}
