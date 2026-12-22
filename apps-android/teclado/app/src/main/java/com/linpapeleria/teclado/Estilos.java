package com.linpapeleria.teclado;

import java.text.Normalizer;

/**
 * Letras decoradas: cambia cada letra por un carácter especial de Unicode
 * (los mismos que usan los teclados de "fuentes"). Se mandan como texto común.
 */
final class Estilos {
    private Estilos() {}

    static final String[] NOMBRES = {
            "Normal", "Negrita", "Cursiva", "Negrita cursiva", "Manuscrita", "Manuscrita negrita",
            "Gótica", "Gótica negrita", "Doble", "Sans", "Sans negrita", "Sans cursiva",
            "Sans negrita cursiva", "Máquina", "Círculos", "Círculos negros", "Cuadrados",
            "Cuadrados negros", "Ancha", "Versalitas", "Burbujas", "Subrayada", "Tachada"
    };

    static int cantidad() { return NOMBRES.length; }

    // Bases de mayúsculas, minúsculas y números (0 = no existe)
    private static final int[] MAY = {0, 0x1D400, 0x1D434, 0x1D468, 0x1D49C, 0x1D4D0, 0x1D504, 0x1D56C,
            0x1D538, 0x1D5A0, 0x1D5D4, 0x1D608, 0x1D63C, 0x1D670, 0x24B6, 0x1F150, 0x1F130, 0x1F170, 0xFF21};
    private static final int[] MIN = {0, 0x1D41A, 0x1D44E, 0x1D482, 0x1D4B6, 0x1D4EA, 0x1D51E, 0x1D586,
            0x1D552, 0x1D5BA, 0x1D5EE, 0x1D622, 0x1D656, 0x1D68A, 0x24D0, 0, 0, 0, 0xFF41};
    private static final int[] NUM = {0, 0x1D7CE, 0, 0, 0, 0, 0, 0,
            0x1D7D8, 0x1D7E2, 0x1D7EC, 0, 0, 0x1D7F6, 0, 0, 0, 0, 0xFF10};

    private static final String VERSALITAS = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ";

    /** Letras que Unicode guarda en otro lugar (huecos de los bloques matemáticos). */
    private static int excepcion(int estilo, int c) {
        switch (estilo) {
            case 2: if (c == 'h') return 0x210E; break;
            case 4:
                switch (c) {
                    case 'B': return 0x212C; case 'E': return 0x2130; case 'F': return 0x2131;
                    case 'H': return 0x210B; case 'I': return 0x2110; case 'L': return 0x2112;
                    case 'M': return 0x2133; case 'R': return 0x211B; case 'e': return 0x212F;
                    case 'g': return 0x210A; case 'o': return 0x2134;
                }
                break;
            case 6:
                switch (c) {
                    case 'C': return 0x212D; case 'H': return 0x210C; case 'I': return 0x2111;
                    case 'R': return 0x211C; case 'Z': return 0x2128;
                }
                break;
            case 8:
                switch (c) {
                    case 'C': return 0x2102; case 'H': return 0x210D; case 'N': return 0x2115;
                    case 'P': return 0x2119; case 'Q': return 0x211A; case 'R': return 0x211D;
                    case 'Z': return 0x2124;
                }
                break;
        }
        return 0;
    }

    /** Convierte un solo carácter base (sin tilde). */
    private static String base(int estilo, int c) {
        if (estilo <= 0) return new String(Character.toChars(c));
        if (estilo == 19) {
            if (c >= 'a' && c <= 'z') return String.valueOf(VERSALITAS.charAt(c - 'a'));
            return new String(Character.toChars(c));
        }
        if (estilo >= 20) {
            if (Character.isWhitespace(c)) return new String(Character.toChars(c));
            String m = estilo == 20 ? "\u035C\u0361" : estilo == 21 ? "\u0332" : "\u0336";
            return new String(Character.toChars(c)) + m;
        }
        int ex = excepcion(estilo, c);
        if (ex != 0) return new String(Character.toChars(ex));
        // Los estilos 15 a 17 solo tienen mayúsculas
        if (estilo >= 15 && estilo <= 17 && c >= 'a' && c <= 'z') c = c - 'a' + 'A';
        if (c >= 'A' && c <= 'Z' && MAY[estilo] != 0) return new String(Character.toChars(MAY[estilo] + c - 'A'));
        if (c >= 'a' && c <= 'z' && MIN[estilo] != 0) return new String(Character.toChars(MIN[estilo] + c - 'a'));
        if (c >= '0' && c <= '9') {
            if (estilo == 14) {
                if (c == '0') return "\u24EA";
                return new String(Character.toChars(0x2460 + c - '1'));
            }
            if (NUM[estilo] != 0) return new String(Character.toChars(NUM[estilo] + c - '0'));
        }
        if (estilo == 18 && c > 0x20 && c < 0x7F) return new String(Character.toChars(0xFF01 + c - 0x21));
        return new String(Character.toChars(c));
    }

    /** Convierte un texto entero. Las tildes y la ñ se arman con la letra decorada + la tilde aparte. */
    static String aplicar(String texto, int estilo) {
        if (estilo <= 0 || texto == null) return texto;
        String nfd = Normalizer.normalize(texto, Normalizer.Form.NFD);
        StringBuilder sb = new StringBuilder();
        int i = 0;
        while (i < nfd.length()) {
            int c = nfd.codePointAt(i);
            i += Character.charCount(c);
            int tipo = Character.getType(c);
            if (tipo == Character.NON_SPACING_MARK || tipo == Character.ENCLOSING_MARK) {
                sb.appendCodePoint(c);
            } else {
                sb.append(base(estilo, c));
            }
        }
        return sb.toString();
    }

    private static java.util.Map<Integer, Integer> inverso;

    private static synchronized java.util.Map<Integer, Integer> inverso() {
        if (inverso != null) return inverso;
        java.util.Map<Integer, Integer> m = new java.util.HashMap<>();
        String bases = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        for (int e = 1; e <= 19; e++) {
            for (int i = 0; i < bases.length(); i++) {
                char c = bases.charAt(i);
                String d = base(e, c);
                int cp = d.codePointAt(0);
                if (d.length() == Character.charCount(cp) && cp != c && !m.containsKey(cp)) m.put(cp, (int) c);
            }
        }
        inverso = m;
        return m;
    }

    /** ¿Es una letra decorada que se puede volver a la normal? */
    static boolean esDecorada(int cp) {
        return inverso().containsKey(cp) || cp == 0x035C || cp == 0x0361 || cp == 0x0332 || cp == 0x0336;
    }

    /** Vuelve un texto decorado a letras comunes (para buscarlo en el diccionario). */
    static String quitar(String texto) {
        if (texto == null) return null;
        java.util.Map<Integer, Integer> m = inverso();
        StringBuilder sb = new StringBuilder();
        int i = 0;
        while (i < texto.length()) {
            int c = texto.codePointAt(i);
            i += Character.charCount(c);
            if (c == 0x035C || c == 0x0361 || c == 0x0332 || c == 0x0336) continue;
            Integer b = m.get(c);
            sb.appendCodePoint(b != null ? b : c);
        }
        return Normalizer.normalize(sb.toString(), Normalizer.Form.NFC);
    }
}
