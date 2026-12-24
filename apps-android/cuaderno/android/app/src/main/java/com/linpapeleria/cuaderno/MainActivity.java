package com.linpapeleria.cuaderno;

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
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Guardar.class);
        registerPlugin(Drive.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // si Android rearma la app (desde recientes o después de cerrarla para liberar memoria)
        // trae el mismo pedido de antes: ese PDF ya se abrió, no se vuelve a abrir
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

    /* Un PDF abierto desde otra app ("Abrir con" o "Compartir"): se copia a la caché de la app
       y se le avisa a la página, que lo suma a la biblioteca y lo abre. */
    private void recibir(Intent intent) {
        if (intent == null) return;
        Uri uri = null;
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action)) uri = intent.getData();
        else if (Intent.ACTION_SEND.equals(action)) uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null) return;
        final Uri u = uri;
        // así no se vuelve a abrir si la actividad se recrea
        intent.setAction(Intent.ACTION_MAIN);
        intent.setData(null);
        new Thread(() -> {
            try {
                String name = nombre(u);
                File dir = new File(getCacheDir(), "abrir");
                dir.mkdirs();
                File out = new File(dir, "documento-" + System.currentTimeMillis() + ".pdf");
                try (InputStream in = getContentResolver().openInputStream(u); OutputStream os = new FileOutputStream(out)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                }
                JSONObject j = new JSONObject();
                j.put("path", "abrir/" + out.getName());
                j.put("name", name);
                try (Writer w = new OutputStreamWriter(new FileOutputStream(new File(dir, "pendiente.json")), "UTF-8")) {
                    w.write(j.toString());
                }
                runOnUiThread(() -> {
                    if (getBridge() != null) getBridge().triggerWindowJSEvent("abrirpdf");
                });
            } catch (Exception e) {
                e.printStackTrace();
            }
        }).start();
    }

    private String nombre(Uri u) {
        String n = null;
        try (Cursor c = getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) n = c.getString(0);
        } catch (Exception e) {
            // sin nombre: se usa el de la dirección
        }
        if (n == null) n = u.getLastPathSegment();
        if (n == null || n.isEmpty()) n = "documento.pdf";
        if (!n.toLowerCase().endsWith(".pdf")) n += ".pdf";
        return n;
    }
}
