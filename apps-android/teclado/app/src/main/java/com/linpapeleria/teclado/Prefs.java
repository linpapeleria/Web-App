package com.linpapeleria.teclado;

import android.content.Context;
import android.content.SharedPreferences;

/** Ajustes guardados del teclado. */
final class Prefs {
    private Prefs() {}

    static final String FONDO = "color_fondo";
    static final String TECLA = "color_tecla";
    static final String ESPECIAL = "color_especial";
    static final String LETRA = "color_letra";
    static final String ACENTO = "color_acento";
    static final String IMG_LETRA = "img_letra";
    static final String IMG_FONDO = "img_fondo"; // 0 = sin fondo
    static final String OPACIDAD = "opacidad";   // 0-100, opacidad de las teclas
    static final String ALTURA = "altura";       // 70-140 %
    static final String BORDES = "bordes";       // dp
    static final String VIBRAR = "vibrar";
    static final String SONIDO = "sonido";
    static final String LETRA_TECLAS = "letra_teclas"; // archivo de letra para las teclas, "" = la del sistema
    static final String ESTILO = "estilo";
    static final String FUENTE = "fuente";        // archivo de letra elegido para frases, "" = ninguna
    static final String RECIENTES = "emojis_recientes";
    static final String VERSION = "version";
    static final String SUGERENCIAS = "sugerencias";
    static final String AUTOCORRECCION = "autocorreccion";
    static final String UNA_MANO = "una_mano"; // 0 normal, 1 derecha, 2 izquierda

    static SharedPreferences de(Context c) {
        return c.getSharedPreferences("teclado", Context.MODE_PRIVATE);
    }

    static int color(SharedPreferences p, String clave) {
        return p.getInt(clave, porDefecto(clave));
    }

    static int porDefecto(String clave) {
        switch (clave) {
            case FONDO: return 0xFFF3EEF5;
            case TECLA: return 0xFFFFFFFF;
            case ESPECIAL: return 0xFFDCD3E3;
            case LETRA: return 0xFF2E2433;
            case ACENTO: return 0xFF9C6ADE;
            case IMG_LETRA: return 0xFF2E2433;
            case IMG_FONDO: return 0xFFFFFFFF;
            default: return 0xFF000000;
        }
    }

    /** Avisa al teclado que algo cambió para que se vuelva a armar. */
    static void cambio(Context c) {
        SharedPreferences p = de(c);
        p.edit().putInt(VERSION, p.getInt(VERSION, 0) + 1).apply();
    }
}
