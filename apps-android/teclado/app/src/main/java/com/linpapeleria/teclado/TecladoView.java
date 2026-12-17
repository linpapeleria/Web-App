package com.linpapeleria.teclado;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Handler;
import android.os.Looper;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/** Dibuja las teclas y maneja los toques. */
class TecladoView extends View {

    interface Oyente {
        void onTecla(Teclas.Tecla t);
        void onTexto(String s);
        void onCursor(int direccion);
        void onEspacioLargo();
        void onToque(Teclas.Tecla t);
    }

    static final class Tema {
        int tecla, especial, letra, acento;
        float bordesDp = 8;
        float altoTeclaDp = 52;
        Typeface letraTeclas;
    }

    private final float d; // densidad
    private Oyente oyente;
    private Tema tema = new Tema();
    private List<List<Teclas.Tecla>> filas = new ArrayList<>();
    private final List<Teclas.Tecla> teclas = new ArrayList<>();
    private final List<RectF> rects = new ArrayList<>();

    private int mayus = 0;           // 0 no, 1 una vez, 2 fija
    private String etiquetaEnter = "⏎";
    private String etiquetaEspacio = "";

    private final Paint pTecla = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pTexto = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint pChico = new Paint(Paint.ANTI_ALIAS_FLAG);

    private final Handler h = new Handler(Looper.getMainLooper());

    // Estado del toque
    private int punteroActivo = -1;
    private Teclas.Tecla apretada;
    private float xInicio;
    private int pasosCursor;
    private boolean moviendoCursor;
    private boolean largoHecho;

    // Ventanita de tildes
    private String[] opciones;
    private RectF rectOpciones;
    private int elegida;

    TecladoView(Context c) {
        super(c);
        d = c.getResources().getDisplayMetrics().density;
        pTexto.setTextAlign(Paint.Align.CENTER);
        pChico.setTextAlign(Paint.Align.CENTER);
        setHapticFeedbackEnabled(true);
    }

    void setOyente(Oyente o) { oyente = o; }

    void setTema(Tema t) {
        tema = t;
        requestLayout();
        invalidate();
    }

    void setFilas(List<List<Teclas.Tecla>> f) {
        filas = f;
        cancelarToque();
        requestLayout();
        calcular(getWidth());
        invalidate();
    }

    void setMayus(int m) {
        if (mayus != m) { mayus = m; invalidate(); }
    }

    void setEtiquetaEnter(String s) { etiquetaEnter = s; invalidate(); }

    void setEtiquetaEspacio(String s) { etiquetaEspacio = s == null ? "" : s; invalidate(); }

    private float altoTecla() { return tema.altoTeclaDp * d; }

    @Override
    protected void onMeasure(int wSpec, int hSpec) {
        int w = MeasureSpec.getSize(wSpec);
        int alto = (int) (filas.size() * altoTecla() + 8 * d);
        setMeasuredDimension(w, alto);
    }

    @Override
    protected void onSizeChanged(int w, int hh, int ow, int oh) {
        calcular(w);
    }

    private void calcular(int w) {
        teclas.clear();
        rects.clear();
        if (w <= 0 || filas.isEmpty()) return;
        float base = 0;
        for (Teclas.Tecla t : filas.get(0)) base += t.ancho;
        float y = 4 * d;
        for (List<Teclas.Tecla> fila : filas) {
            float suma = 0;
            for (Teclas.Tecla t : fila) suma += t.ancho;
            float unidad = w / Math.max(suma, base);
            float x = (w - unidad * suma) / 2f;
            for (Teclas.Tecla t : fila) {
                teclas.add(t);
                rects.add(new RectF(x, y, x + unidad * t.ancho, y + altoTecla()));
                x += unidad * t.ancho;
            }
            y += altoTecla();
        }
    }

    private Teclas.Tecla buscar(float x, float y) {
        int mejor = -1;
        float dist = Float.MAX_VALUE;
        for (int i = 0; i < rects.size(); i++) {
            RectF r = rects.get(i);
            if (r.contains(x, y)) return teclas.get(i);
            float dx = Math.max(Math.max(r.left - x, 0), x - r.right);
            float dy = Math.max(Math.max(r.top - y, 0), y - r.bottom);
            float dd = dx * dx + dy * dy;
            if (dd < dist) { dist = dd; mejor = i; }
        }
        return mejor >= 0 && dist < (20 * d) * (20 * d) ? teclas.get(mejor) : null;
    }

    private RectF rectDe(Teclas.Tecla t) {
        int i = teclas.indexOf(t);
        return i >= 0 ? rects.get(i) : null;
    }

    static int contraste(int fondo) {
        double lum = (0.299 * Color.red(fondo) + 0.587 * Color.green(fondo) + 0.114 * Color.blue(fondo)) / 255.0;
        return lum > 0.6 ? 0xFF222222 : 0xFFFFFFFF;
    }

    private static int mezclar(int a, int b, float f) {
        int r = (int) (Color.red(a) + (Color.red(b) - Color.red(a)) * f);
        int g = (int) (Color.green(a) + (Color.green(b) - Color.green(a)) * f);
        int bl = (int) (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * f);
        return Color.argb(Color.alpha(a), r, g, bl);
    }

    private String etiqueta(Teclas.Tecla t) {
        switch (t.codigo) {
            case Teclas.SHIFT: return mayus == 0 ? "⇧" : mayus == 1 ? "⬆" : "⇪";
            case Teclas.ENTER: return etiquetaEnter;
            case Teclas.ESPACIO: return etiquetaEspacio;
        }
        if (mayus > 0 && t.texto != null) return t.etiqueta.toUpperCase();
        return t.etiqueta;
    }

    @Override
    protected void onDraw(Canvas c) {
        float sep = 3 * d, sepV = 5 * d;
        float radio = tema.bordesDp * d;
        for (int i = 0; i < teclas.size(); i++) {
            Teclas.Tecla t = teclas.get(i);
            RectF r = rects.get(i);
            RectF k = new RectF(r.left + sep, r.top + sepV / 2, r.right - sep, r.bottom - sepV / 2);
            int col;
            if (t.codigo == Teclas.ENTER || (t.codigo == Teclas.SHIFT && mayus == 2)) col = tema.acento;
            else col = t.especial ? tema.especial : tema.tecla;
            if (t == apretada && opciones == null) col = mezclar(col, tema.acento, 0.35f);
            pTecla.setColor(col);
            c.drawRoundRect(k, radio, radio, pTecla);

            String et = etiqueta(t);
            if (et.isEmpty()) continue;
            boolean larga = et.length() > 2 && t.especial && t.codigo != Teclas.EMOJI;
            int colTexto = (t.codigo == Teclas.ENTER || (t.codigo == Teclas.SHIFT && mayus == 2))
                    ? contraste(tema.acento) : tema.letra;
            Paint p = pTexto;
            p.setColor(colTexto);
            p.setTypeface(t.especial || t.codigo == Teclas.ESPACIO ? Typeface.DEFAULT : tema.letraTeclas);
            float tam = larga ? k.height() * 0.30f : k.height() * 0.42f;
            if (t.codigo == Teclas.ESPACIO) tam = k.height() * 0.30f;
            p.setTextSize(tam);
            float y = k.centerY() - (p.descent() + p.ascent()) / 2;
            c.drawText(et, k.centerX(), y, p);

            // numerito o puntito que avisa que hay más opciones al mantener apretada
            if (t.pista != null) {
                pChico.setColor(tema.letra);
                pChico.setAlpha(150);
                pChico.setTypeface(Typeface.DEFAULT);
                pChico.setTextSize(k.height() * 0.22f);
                c.drawText(t.pista, k.right - k.width() * 0.17f, k.top + k.height() * 0.28f, pChico);
            } else if (t.variantes != null && t.variantes.length > 0 && !t.especial) {
                pChico.setColor(tema.letra);
                pChico.setAlpha(90);
                pChico.setTextSize(k.height() * 0.2f);
                c.drawText("·", k.right - k.width() * 0.18f, k.top + k.height() * 0.3f, pChico);
            }
        }
        if (opciones != null && rectOpciones != null) dibujarOpciones(c, radio);
    }

    private void dibujarOpciones(Canvas c, float radio) {
        pTecla.setColor(tema.tecla);
        c.drawRoundRect(rectOpciones, radio, radio, pTecla);
        Paint borde = new Paint(Paint.ANTI_ALIAS_FLAG);
        borde.setStyle(Paint.Style.STROKE);
        borde.setStrokeWidth(1.5f * d);
        borde.setColor(tema.acento);
        c.drawRoundRect(rectOpciones, radio, radio, borde);
        float ancho = rectOpciones.width() / opciones.length;
        pTexto.setTypeface(tema.letraTeclas);
        pTexto.setTextSize(rectOpciones.height() * 0.45f);
        for (int i = 0; i < opciones.length; i++) {
            RectF cel = new RectF(rectOpciones.left + i * ancho, rectOpciones.top,
                    rectOpciones.left + (i + 1) * ancho, rectOpciones.bottom);
            if (i == elegida) {
                pTecla.setColor(tema.acento);
                c.drawRoundRect(new RectF(cel.left + 2 * d, cel.top + 2 * d, cel.right - 2 * d, cel.bottom - 2 * d),
                        radio, radio, pTecla);
                pTexto.setColor(contraste(tema.acento));
            } else {
                pTexto.setColor(tema.letra);
            }
            String s = mayus > 0 ? opciones[i].toUpperCase() : opciones[i];
            float y = cel.centerY() - (pTexto.descent() + pTexto.ascent()) / 2;
            c.drawText(s, cel.centerX(), y, pTexto);
        }
    }

    // ---------- Toques ----------

    private final Runnable repetirBorrar = new Runnable() {
        @Override public void run() {
            if (apretada != null && apretada.codigo == Teclas.BORRAR && oyente != null) {
                oyente.onTecla(apretada);
                h.postDelayed(this, 55);
            }
        }
    };

    private final Runnable largo = new Runnable() {
        @Override public void run() {
            if (apretada == null || moviendoCursor) return;
            largoHecho = true;
            if (apretada.codigo == Teclas.ESPACIO) {
                if (oyente != null) oyente.onEspacioLargo();
                apretada = null;
                invalidate();
                return;
            }
            if (apretada.variantes != null) mostrarOpciones(apretada);
        }
    };

    private void mostrarOpciones(Teclas.Tecla t) {
        RectF r = rectDe(t);
        if (r == null) return;
        String[] ops = new String[t.variantes.length + 1];
        ops[0] = t.texto;
        System.arraycopy(t.variantes, 0, ops, 1, t.variantes.length);
        float celda = Math.min(r.width(), 44 * d);
        float ancho = celda * ops.length;
        float izq = r.centerX() - celda / 2f;
        if (izq + ancho > getWidth()) izq = getWidth() - ancho;
        if (izq < 0) izq = 0;
        float arriba = Math.max(0, r.top - altoTecla() * 0.95f);
        rectOpciones = new RectF(izq, arriba, izq + ancho, arriba + altoTecla() * 0.95f);
        opciones = ops;
        elegida = ops.length > 1 ? 1 : 0;
        if (r.centerX() < rectOpciones.left || r.centerX() > rectOpciones.right) elegida = 0;
        performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS);
        invalidate();
    }

    private void cancelarToque() {
        h.removeCallbacks(largo);
        h.removeCallbacks(repetirBorrar);
        apretada = null;
        opciones = null;
        rectOpciones = null;
        punteroActivo = -1;
        moviendoCursor = false;
        largoHecho = false;
    }

    /** Termina la tecla que estaba apretada (por ejemplo, si llega otro dedo). */
    private void soltar(boolean cancelada) {
        h.removeCallbacks(largo);
        h.removeCallbacks(repetirBorrar);
        Teclas.Tecla t = apretada;
        if (t != null && !cancelada && oyente != null) {
            if (opciones != null) {
                if (elegida >= 0 && elegida < opciones.length) oyente.onTexto(opciones[elegida]);
            } else if (!largoHecho && !moviendoCursor && t.codigo != Teclas.BORRAR) {
                oyente.onTecla(t);
            }
        }
        apretada = null;
        opciones = null;
        rectOpciones = null;
        moviendoCursor = false;
        largoHecho = false;
        invalidate();
    }

    private void apretar(float x, float y) {
        Teclas.Tecla t = buscar(x, y);
        apretada = t;
        largoHecho = false;
        moviendoCursor = false;
        xInicio = x;
        pasosCursor = 0;
        if (t == null) return;
        if (oyente != null) oyente.onToque(t);
        if (t.codigo == Teclas.BORRAR) {
            if (oyente != null) oyente.onTecla(t);
            h.postDelayed(repetirBorrar, 400);
        } else if (t.variantes != null || t.codigo == Teclas.ESPACIO) {
            h.postDelayed(largo, t.codigo == Teclas.ESPACIO ? 600 : 350);
        }
        invalidate();
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: {
                punteroActivo = e.getPointerId(0);
                apretar(e.getX(), e.getY());
                return true;
            }
            case MotionEvent.ACTION_POINTER_DOWN: {
                // escritura rápida: la tecla anterior cuenta y empieza la nueva
                soltar(false);
                int i = e.getActionIndex();
                punteroActivo = e.getPointerId(i);
                apretar(e.getX(i), e.getY(i));
                return true;
            }
            case MotionEvent.ACTION_MOVE: {
                int i = e.findPointerIndex(punteroActivo);
                if (i < 0 || apretada == null) return true;
                float x = e.getX(i), y = e.getY(i);
                if (opciones != null && rectOpciones != null) {
                    float ancho = rectOpciones.width() / opciones.length;
                    int n = (int) Math.floor((x - rectOpciones.left) / ancho);
                    n = Math.max(0, Math.min(opciones.length - 1, n));
                    if (n != elegida) { elegida = n; invalidate(); }
                    return true;
                }
                if (apretada.codigo == Teclas.ESPACIO && !largoHecho) {
                    float paso = 14 * d;
                    int pasos = (int) ((x - xInicio) / paso);
                    if (Math.abs(x - xInicio) > 18 * d) {
                        if (!moviendoCursor) { moviendoCursor = true; h.removeCallbacks(largo); }
                    }
                    if (moviendoCursor && oyente != null) {
                        while (pasosCursor < pasos) { oyente.onCursor(1); pasosCursor++; }
                        while (pasosCursor > pasos) { oyente.onCursor(-1); pasosCursor--; }
                    }
                    return true;
                }
                if (apretada.codigo != Teclas.BORRAR && !largoHecho) {
                    Teclas.Tecla t = buscar(x, y);
                    if (t != null && t != apretada) {
                        h.removeCallbacks(largo);
                        apretada = t;
                        if (t.variantes != null) h.postDelayed(largo, 350);
                        invalidate();
                    }
                }
                return true;
            }
            case MotionEvent.ACTION_POINTER_UP: {
                if (e.getPointerId(e.getActionIndex()) == punteroActivo) {
                    soltar(false);
                    punteroActivo = -1;
                }
                return true;
            }
            case MotionEvent.ACTION_UP:
                soltar(false);
                punteroActivo = -1;
                return true;
            case MotionEvent.ACTION_CANCEL:
                soltar(true);
                punteroActivo = -1;
                return true;
        }
        return super.onTouchEvent(e);
    }

    @Override
    protected void onDetachedFromWindow() {
        super.onDetachedFromWindow();
        cancelarToque();
    }
}
