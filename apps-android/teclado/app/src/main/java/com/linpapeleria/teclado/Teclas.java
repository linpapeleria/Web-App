package com.linpapeleria.teclado;

import java.util.ArrayList;
import java.util.List;

/** Distribución de las teclas. */
final class Teclas {
    private Teclas() {}

    static final int SHIFT = -1, BORRAR = -2, SIMBOLOS = -3, LETRAS = -4, SIMBOLOS2 = -5,
            ENTER = -6, CAMBIAR = -7, ESPACIO = 32;

    static final class Tecla {
        final String etiqueta;
        final String texto;    // lo que escribe (null para teclas especiales)
        final int codigo;      // 0 = escribe texto
        final float ancho;     // en "teclas"
        final String[] variantes;
        final boolean especial;

        Tecla(String etiqueta, String texto, int codigo, float ancho, String[] variantes, boolean especial) {
            this.etiqueta = etiqueta;
            this.texto = texto;
            this.codigo = codigo;
            this.ancho = ancho;
            this.variantes = variantes;
            this.especial = especial;
        }
    }

    private static Tecla letra(String s) {
        return new Tecla(s, s, 0, 1f, variantes(s), false);
    }

    private static Tecla esp(String etiqueta, int codigo, float ancho) {
        return new Tecla(etiqueta, null, codigo, ancho, null, true);
    }

    static String[] variantes(String s) {
        switch (s) {
            case "a": return new String[]{"á", "à", "ä", "â", "ã", "å", "æ", "ª"};
            case "e": return new String[]{"é", "è", "ë", "ê", "€"};
            case "i": return new String[]{"í", "ì", "ï", "î"};
            case "o": return new String[]{"ó", "ò", "ö", "ô", "õ", "ø", "œ", "º"};
            case "u": return new String[]{"ú", "ù", "ü", "û"};
            case "n": return new String[]{"ñ"};
            case "c": return new String[]{"ç", "©"};
            case "s": return new String[]{"ß", "$"};
            case "y": return new String[]{"ý", "ÿ"};
            case ".": return new String[]{"…", "!", "?", "¡", "¿", ":", ";", "@"};
            case ",": return new String[]{";", ":", "'", "\"", "-", "_"};
            case "?": return new String[]{"¿", "‽"};
            case "!": return new String[]{"¡"};
            case "-": return new String[]{"–", "—", "·", "•"};
            case "\"": return new String[]{"“", "”", "«", "»"};
            case "'": return new String[]{"‘", "’"};
            case "$": return new String[]{"€", "£", "¥", "¢"};
            case "1": return new String[]{"¹", "½", "⅓", "¼"};
            case "2": return new String[]{"²"};
            case "3": return new String[]{"³", "¾"};
            case "0": return new String[]{"°", "∅"};
            default: return null;
        }
    }

    private static List<Tecla> fila(String letras) {
        List<Tecla> f = new ArrayList<>();
        for (String s : letras.split(" ")) f.add(letra(s));
        return f;
    }

    private static List<Tecla> filaAbajo(String modo, String etiquetaModo, boolean cambiar) {
        List<Tecla> f = new ArrayList<>();
        int codigoModo = modo.equals("letras") ? SIMBOLOS : LETRAS;
        f.add(esp(etiquetaModo, codigoModo, 1.5f));
        if (cambiar) f.add(esp("🌐", CAMBIAR, 1f));
        f.add(letra(","));
        f.add(new Tecla(" ", " ", ESPACIO, cambiar ? 4f : 5f, null, false));
        f.add(letra("."));
        f.add(esp("⏎", ENTER, 1.5f));
        return f;
    }

    static List<List<Tecla>> letras(boolean cambiar) {
        List<List<Tecla>> filas = new ArrayList<>();
        filas.add(fila("q w e r t y u i o p"));
        filas.add(fila("a s d f g h j k l ñ"));
        List<Tecla> f3 = new ArrayList<>();
        f3.add(esp("⇧", SHIFT, 1.5f));
        f3.addAll(fila("z x c v b n m"));
        f3.add(esp("⌫", BORRAR, 1.5f));
        filas.add(f3);
        filas.add(filaAbajo("letras", "?123", cambiar));
        return filas;
    }

    static List<List<Tecla>> simbolos(boolean cambiar) {
        List<List<Tecla>> filas = new ArrayList<>();
        filas.add(fila("1 2 3 4 5 6 7 8 9 0"));
        filas.add(fila("@ # $ _ & - + ( ) /"));
        List<Tecla> f3 = new ArrayList<>();
        f3.add(esp("=\\<", SIMBOLOS2, 1.5f));
        f3.addAll(fila("* \" ' : ; ! ?"));
        f3.add(esp("⌫", BORRAR, 1.5f));
        filas.add(f3);
        filas.add(filaAbajo("simbolos", "ABC", cambiar));
        return filas;
    }

    static List<List<Tecla>> simbolos2(boolean cambiar) {
        List<List<Tecla>> filas = new ArrayList<>();
        filas.add(fila("~ ` | • √ π ÷ × ¶ ∆"));
        filas.add(fila("£ € ¥ ^ ° = { } \\ %"));
        List<Tecla> f3 = new ArrayList<>();
        f3.add(esp("?123", SIMBOLOS, 1.5f));
        f3.addAll(fila("© ® ™ ✓ [ ] < >"));
        f3.add(esp("⌫", BORRAR, 1.5f));
        filas.add(f3);
        filas.add(filaAbajo("simbolos", "ABC", cambiar));
        return filas;
    }

    /** Teclado de números para campos numéricos o de teléfono. */
    static List<List<Tecla>> numeros(boolean cambiar) {
        List<List<Tecla>> filas = new ArrayList<>();
        filas.add(fila("1 2 3 -"));
        filas.add(fila("4 5 6 ,"));
        filas.add(fila("7 8 9 ."));
        List<Tecla> f4 = new ArrayList<>();
        f4.add(esp("ABC", LETRAS, 1f));
        f4.add(letra("0"));
        f4.add(esp("⌫", BORRAR, 1f));
        f4.add(esp("⏎", ENTER, 1f));
        filas.add(f4);
        return filas;
    }
}
