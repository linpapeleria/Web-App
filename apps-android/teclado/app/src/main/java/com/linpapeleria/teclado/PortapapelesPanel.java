package com.linpapeleria.teclado;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.text.TextUtils;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;

/** Panel con lo último que copiaste: tocar pega, mantener fija, ✕ borra. */
class PortapapelesPanel extends LinearLayout {

    interface Oyente {
        void onPegar(String texto);
        void onVolver();
        void onImagen(Capturas.Item it);
        void onPedirCapturas();
    }

    private final float d;
    private final SharedPreferences prefs;
    private final TecladoView.Tema tema;
    private final Oyente oyente;
    private final LinearLayout lista;

    PortapapelesPanel(Context c, int alto, TecladoView.Tema tema, SharedPreferences prefs, Oyente o) {
        super(c);
        this.prefs = prefs;
        this.tema = tema;
        this.oyente = o;
        d = c.getResources().getDisplayMetrics().density;
        setOrientation(VERTICAL);

        int altoCapturas = (int) (78 * d);
        addView(armarCapturas(c), new LayoutParams(LayoutParams.MATCH_PARENT, altoCapturas));

        ScrollView sv = new ScrollView(c);
        lista = new LinearLayout(c);
        lista.setOrientation(VERTICAL);
        lista.setPadding((int) (6 * d), (int) (4 * d), (int) (6 * d), (int) (4 * d));
        sv.addView(lista);
        int altoBarra = (int) (46 * d);
        addView(sv, new LayoutParams(LayoutParams.MATCH_PARENT, Math.max(alto - altoBarra - altoCapturas, (int) (80 * d))));

        LinearLayout abajo = new LinearLayout(c);
        abajo.setGravity(Gravity.CENTER_VERTICAL);
        abajo.addView(boton("ABC", v -> oyente.onVolver()), new LayoutParams(0, (int) (40 * d), 1.5f));
        abajo.addView(new TextView(c), new LayoutParams(0, 1, 3.5f));
        abajo.addView(boton("Borrar todo", v -> borrarTodo()), new LayoutParams(0, (int) (40 * d), 2.5f));
        addView(abajo, new LayoutParams(LayoutParams.MATCH_PARENT, altoBarra));
        cargar();
    }

    /** Fila de arriba con las últimas capturas de pantalla. */
    private android.view.View armarCapturas(Context c) {
        HorizontalScrollView hs = new HorizontalScrollView(c);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout fila = new LinearLayout(c);
        fila.setGravity(Gravity.CENTER_VERTICAL);
        fila.setPadding((int) (6 * d), (int) (4 * d), (int) (6 * d), (int) (4 * d));
        hs.addView(fila);
        if (!Capturas.permitido(c)) {
            TextView t = boton("📷 Ver tus capturas acá", v -> oyente.onPedirCapturas());
            t.setPadding((int) (14 * d), 0, (int) (14 * d), 0);
            fila.addView(t, new LayoutParams(LayoutParams.WRAP_CONTENT, (int) (40 * d)));
            return hs;
        }
        Handler h = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            java.util.List<Capturas.Item> items = Capturas.ultimas(c, 12);
            for (Capturas.Item it : items) {
                Bitmap b = Capturas.miniatura(c, it);
                if (b == null) continue;
                h.post(() -> {
                    ImageView iv = new ImageView(c);
                    iv.setImageBitmap(b);
                    iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
                    GradientDrawable g = new GradientDrawable();
                    g.setColor(tema.tecla);
                    g.setCornerRadius(tema.bordesDp * d);
                    iv.setBackground(g);
                    iv.setClipToOutline(true);
                    iv.setOnClickListener(v -> oyente.onImagen(it));
                    LayoutParams lp = new LayoutParams((int) (56 * d), (int) (70 * d));
                    lp.rightMargin = (int) (6 * d);
                    fila.addView(iv, lp);
                });
            }
            if (items.isEmpty()) h.post(() -> {
                TextView t = new TextView(c);
                t.setText("Tus capturas aparecen acá");
                t.setTextColor(tema.letra);
                t.setPadding((int) (8 * d), 0, 0, 0);
                fila.addView(t);
            });
        }).start();
        return hs;
    }

    private TextView boton(String texto, OnClickListener l) {
        TextView t = new TextView(getContext());
        t.setText(texto);
        t.setTextSize(15);
        t.setTextColor(tema.letra);
        t.setGravity(Gravity.CENTER);
        GradientDrawable g = new GradientDrawable();
        g.setColor(tema.especial);
        g.setCornerRadius(tema.bordesDp * d);
        t.setBackground(g);
        t.setOnClickListener(l);
        return t;
    }

    private void borrarTodo() {
        List<Portapapeles.Item> items = Portapapeles.lista(prefs);
        items.removeIf(it -> !it.fijado);
        Portapapeles.guardar(prefs, items);
        cargar();
    }

    private void cargar() {
        lista.removeAllViews();
        List<Portapapeles.Item> items = Portapapeles.lista(prefs);
        if (items.isEmpty()) {
            TextView t = new TextView(getContext());
            t.setText("Lo que copies aparece acá");
            t.setTextColor(tema.letra);
            t.setGravity(Gravity.CENTER);
            t.setPadding(0, (int) (30 * d), 0, 0);
            lista.addView(t);
            return;
        }
        for (Portapapeles.Item it : items) {
            LinearLayout fila = new LinearLayout(getContext());
            fila.setGravity(Gravity.CENTER_VERTICAL);
            GradientDrawable g = new GradientDrawable();
            g.setColor(tema.tecla);
            g.setCornerRadius(tema.bordesDp * d);
            fila.setBackground(g);
            fila.setPadding((int) (12 * d), (int) (8 * d), (int) (4 * d), (int) (8 * d));

            TextView t = new TextView(getContext());
            t.setText((it.fijado ? "📌 " : "") + it.texto);
            t.setTextSize(15);
            t.setTextColor(tema.letra);
            t.setMaxLines(2);
            t.setEllipsize(TextUtils.TruncateAt.END);
            fila.addView(t, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));

            TextView x = new TextView(getContext());
            x.setText("✕");
            x.setTextSize(16);
            x.setTextColor(tema.letra);
            x.setPadding((int) (12 * d), (int) (4 * d), (int) (10 * d), (int) (4 * d));
            x.setOnClickListener(v -> {
                List<Portapapeles.Item> todos = Portapapeles.lista(prefs);
                todos.removeIf(o -> o.texto.equals(it.texto));
                Portapapeles.guardar(prefs, todos);
                cargar();
            });
            fila.addView(x);

            fila.setOnClickListener(v -> oyente.onPegar(it.texto));
            fila.setOnLongClickListener(v -> {
                List<Portapapeles.Item> todos = Portapapeles.lista(prefs);
                for (Portapapeles.Item o : todos) if (o.texto.equals(it.texto)) o.fijado = !o.fijado;
                Portapapeles.guardar(prefs, todos);
                cargar();
                return true;
            });
            LayoutParams lp = new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
            lp.bottomMargin = (int) (6 * d);
            lista.addView(fila, lp);
        }
    }
}
