package com.linpapeleria.teclado;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.GridView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Resultados de la búsqueda de imágenes: tocar manda, mantener guarda en el celu. */
class ImagenesPanel extends LinearLayout {

    interface Oyente {
        void onElegir(BuscadorImagenes.Resultado r);
        void onGuardar(BuscadorImagenes.Resultado r);
        void onOtraBusqueda();
        void onGoogle();
        void onVolver();
    }

    private final float d;
    private final TecladoView.Tema tema;
    private final TextView estado;
    private final GridView grilla;
    private final List<BuscadorImagenes.Resultado> items = new ArrayList<>();
    private final Map<String, Bitmap> minis = new HashMap<>();
    private final Handler h = new Handler(Looper.getMainLooper());
    private volatile boolean vivo = true;

    ImagenesPanel(Context c, int alto, TecladoView.Tema tema, String consulta, Oyente o) {
        super(c);
        this.tema = tema;
        d = c.getResources().getDisplayMetrics().density;
        setOrientation(VERTICAL);

        estado = new TextView(c);
        estado.setTextColor(tema.letra);
        estado.setTextSize(13);
        estado.setGravity(Gravity.CENTER_VERTICAL);
        estado.setPadding((int) (10 * d), 0, (int) (10 * d), 0);
        estado.setText("Buscando \u201C" + consulta + "\u201D…");
        addView(estado, new LayoutParams(LayoutParams.MATCH_PARENT, (int) (26 * d)));

        grilla = new GridView(c);
        grilla.setNumColumns(3);
        grilla.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
        grilla.setHorizontalSpacing((int) (4 * d));
        grilla.setVerticalSpacing((int) (4 * d));
        grilla.setPadding((int) (4 * d), 0, (int) (4 * d), 0);
        grilla.setSelector(new android.graphics.drawable.ColorDrawable(0));
        grilla.setAdapter(new Adaptador());
        grilla.setOnItemClickListener((p, v, pos, id) -> o.onElegir(items.get(pos)));
        grilla.setOnItemLongClickListener((p, v, pos, id) -> { o.onGuardar(items.get(pos)); return true; });
        int altoBarra = (int) (46 * d);
        addView(grilla, new LayoutParams(LayoutParams.MATCH_PARENT, Math.max(alto - altoBarra - (int) (26 * d), (int) (120 * d))));

        LinearLayout abajo = new LinearLayout(c);
        abajo.setGravity(Gravity.CENTER_VERTICAL);
        abajo.addView(boton("ABC", v -> o.onVolver()), new LayoutParams(0, (int) (40 * d), 1.4f));
        abajo.addView(espacio(c), new LayoutParams(0, 1, 0.2f));
        abajo.addView(boton("🔍 Otra", v -> o.onOtraBusqueda()), new LayoutParams(0, (int) (40 * d), 2f));
        abajo.addView(espacio(c), new LayoutParams(0, 1, 0.2f));
        abajo.addView(boton("Google Imágenes", v -> o.onGoogle()), new LayoutParams(0, (int) (40 * d), 3f));
        addView(abajo, new LayoutParams(LayoutParams.MATCH_PARENT, altoBarra));

        new Thread(() -> {
            List<BuscadorImagenes.Resultado> res;
            try {
                res = BuscadorImagenes.buscar(consulta);
            } catch (Exception e) {
                h.post(() -> estado.setText("No pude buscar. ¿Tenés internet?"));
                return;
            }
            h.post(() -> {
                items.addAll(res);
                estado.setText(res.isEmpty() ? "Sin resultados" : "Tocá para mandar · mantené para guardar");
                ((BaseAdapter) grilla.getAdapter()).notifyDataSetChanged();
            });
            for (BuscadorImagenes.Resultado r : res) {
                if (!vivo) return;
                Bitmap b = BuscadorImagenes.miniatura(r.miniatura);
                if (b == null) continue;
                h.post(() -> {
                    minis.put(r.miniatura, b);
                    ((BaseAdapter) grilla.getAdapter()).notifyDataSetChanged();
                });
            }
        }).start();
    }

    void cerrar() { vivo = false; }

    void mostrarEstado(String s) { estado.setText(s); }

    private static View espacio(Context c) { return new View(c); }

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

    private class Adaptador extends BaseAdapter {
        @Override public int getCount() { return items.size(); }
        @Override public Object getItem(int i) { return items.get(i); }
        @Override public long getItemId(int i) { return i; }

        @Override
        public View getView(int i, View v, ViewGroup p) {
            ImageView iv = v instanceof ImageView ? (ImageView) v : new ImageView(getContext());
            iv.setScaleType(ImageView.ScaleType.CENTER_CROP);
            iv.setLayoutParams(new GridView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (int) (96 * d)));
            GradientDrawable g = new GradientDrawable();
            g.setColor(tema.tecla);
            g.setCornerRadius(tema.bordesDp * d);
            iv.setBackground(g);
            iv.setClipToOutline(true);
            Bitmap b = minis.get(items.get(i).miniatura);
            iv.setImageBitmap(b);
            return iv;
        }
    }
}
