package com.linpapeleria.calcar;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

// Calcar Todo en Uno: la pantalla queda prendida mientras se calca, y recibe imágenes o links
// desde "Compartir" de otras apps (Pinterest, la galería, WhatsApp...).
public class MainActivity extends BridgeActivity {
    private static final int MAXIMO = 25 * 1024 * 1024;
    private static volatile String compartido = "";

    /** Lo que llegó por "Compartir" (una imagen como data URL, o "texto:..."), una sola vez. */
    static String tomarCompartido() {
        String s = compartido;
        compartido = "";
        return s;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CompartidoPlugin.class);
        recibir(getIntent());
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        recibir(intent);
        WebView web = getBridge().getWebView();
        web.post(() -> web.evaluateJavascript("window.revisarCompartido && window.revisarCompartido()", null));
    }

    @SuppressWarnings("deprecation")
    private void recibir(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String tipo = intent.getType() == null ? "" : intent.getType();
        try {
            if (tipo.startsWith("image/")) {
                Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (uri != null) {
                    try (InputStream in = getContentResolver().openInputStream(uri)) {
                        if (in != null) {
                            ByteArrayOutputStream out = new ByteArrayOutputStream();
                            byte[] buf = new byte[65536];
                            int n, total = 0;
                            boolean grande = false;
                            while ((n = in.read(buf)) > 0) {
                                total += n;
                                if (total > MAXIMO) { grande = true; break; }
                                out.write(buf, 0, n);
                            }
                            if (!grande) compartido = "data:" + tipo + ";base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
                        }
                    }
                }
            } else {
                String texto = intent.getStringExtra(Intent.EXTRA_TEXT);
                if (texto != null) compartido = "texto:" + texto;
            }
        } catch (Exception e) {
            compartido = "";
        }
        setIntent(new Intent(Intent.ACTION_MAIN));
    }
}
