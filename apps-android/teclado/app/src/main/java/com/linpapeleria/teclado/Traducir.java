package com.linpapeleria.teclado;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

/**
 * Pantalla invisible que abre el traductor de Google con el texto del teclado.
 * Si el traductor devuelve la traducción, el teclado la pone en lugar del original.
 */
public class Traducir extends Activity {

    private static final String PAQUETE = "com.google.android.apps.translate";
    private static String original, resultado;
    private static boolean eraSeleccion, enFrase;
    private static long cuando;

    static synchronized void preparar(String texto, boolean seleccion, boolean frase) {
        original = texto;
        eraSeleccion = seleccion;
        enFrase = frase;
        resultado = null;
    }

    /** {original, traducido, "1" si era una selección, "1" si era la frase}, o null. Se usa una sola vez. */
    static synchronized String[] tomarResultado() {
        if (resultado == null || original == null) return null;
        if (System.currentTimeMillis() - cuando > 5 * 60 * 1000) { resultado = null; return null; }
        String[] r = {original, resultado, eraSeleccion ? "1" : "0", enFrase ? "1" : "0"};
        resultado = null;
        original = null;
        return r;
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        String texto = getIntent().getStringExtra("texto");
        if (texto == null) texto = "";
        if (texto.isEmpty()) {
            Intent app = getPackageManager().getLaunchIntentForPackage(PAQUETE);
            abrir(app != null ? app : new Intent(Intent.ACTION_VIEW, Uri.parse("https://translate.google.com/")));
            finish();
            return;
        }
        Intent i = new Intent(Intent.ACTION_PROCESS_TEXT);
        i.setType("text/plain");
        i.putExtra(Intent.EXTRA_PROCESS_TEXT, texto);
        i.putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, false);
        i.setPackage(PAQUETE);
        if (i.resolveActivity(getPackageManager()) != null) {
            try {
                startActivityForResult(i, 1);
                return;
            } catch (Exception ignored) {}
        }
        abrir(new Intent(Intent.ACTION_VIEW,
                Uri.parse("https://translate.google.com/?sl=auto&tl=es&op=translate&text=" + Uri.encode(texto))));
        finish();
    }

    private void abrir(Intent i) {
        try {
            startActivity(i);
        } catch (Exception e) {
            Toast.makeText(this, "No encontré el traductor", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onActivityResult(int pedido, int res, Intent datos) {
        super.onActivityResult(pedido, res, datos);
        if (res == RESULT_OK && datos != null) {
            CharSequence r = datos.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
            if (r != null && r.length() > 0) {
                synchronized (Traducir.class) {
                    resultado = r.toString();
                    cuando = System.currentTimeMillis();
                }
            }
        }
        finish();
    }
}
