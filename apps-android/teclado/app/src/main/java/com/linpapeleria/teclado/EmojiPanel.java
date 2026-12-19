package com.linpapeleria.teclado;

import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.GridView;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Panel de emojis con pestañas por grupo. */
class EmojiPanel extends LinearLayout {

    interface Oyente {
        void onEmoji(String e);
        void onVolver();
        void onBorrar();
        void onBuscar();
    }

    private final float d;
    private final Oyente oyente;
    private final TecladoView.Tema tema;
    private final String recientes;
    private final LinearLayout pestanas;
    private final GridView grilla;
    private String[] actuales = new String[0];
    private int grupo;
    private boolean anchos; // emoticones armados: menos columnas y letra más chica

    EmojiPanel(Context c, int alto, TecladoView.Tema tema, String recientes, Oyente o) {
        super(c);
        this.oyente = o;
        this.tema = tema;
        this.recientes = recientes == null ? "" : recientes;
        d = c.getResources().getDisplayMetrics().density;
        setOrientation(VERTICAL);

        HorizontalScrollView hs = new HorizontalScrollView(c);
        hs.setHorizontalScrollBarEnabled(false);
        pestanas = new LinearLayout(c);
        hs.addView(pestanas);
        addView(hs, new LayoutParams(LayoutParams.MATCH_PARENT, (int) (40 * d)));
        for (int i = 0; i < Emojis.PESTANAS.length; i++) {
            final int n = i;
            TextView t = new TextView(c);
            t.setText(Emojis.PESTANAS[i]);
            boolean texto = i == Emojis.KAOMOJI || i == Emojis.KAWAII || i == Emojis.ASCII;
            t.setTextSize(texto ? 15 : 20);
            t.setTextColor(tema.letra);
            t.setGravity(Gravity.CENTER);
            t.setPadding(texto ? (int) (10 * d) : 0, 0, texto ? (int) (10 * d) : 0, 0);
            t.setOnClickListener(v -> elegir(n));
            pestanas.addView(t, new LinearLayout.LayoutParams(texto ? LayoutParams.WRAP_CONTENT : (int) (46 * d), LayoutParams.MATCH_PARENT));
        }

        grilla = new GridView(c);
        grilla.setNumColumns(8);
        grilla.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
        grilla.setVerticalScrollBarEnabled(false);
        grilla.setSelector(new android.graphics.drawable.ColorDrawable(0));
        grilla.setAdapter(new Adaptador());
        grilla.setOnItemClickListener((p, v, pos, id) -> {
            if (pos < actuales.length) oyente.onEmoji(actuales[pos]);
        });
        int altoBarra = (int) (46 * d);
        addView(grilla, new LayoutParams(LayoutParams.MATCH_PARENT, Math.max(alto - (int) (40 * d) - altoBarra, (int) (120 * d))));

        LinearLayout abajo = new LinearLayout(c);
        abajo.setGravity(Gravity.CENTER_VERTICAL);
        abajo.addView(boton("ABC", v -> oyente.onVolver()), new LayoutParams(0, (int) (40 * d), 1.5f));
        View h1 = new View(c);
        abajo.addView(h1, new LayoutParams(0, 1, 0.3f));
        abajo.addView(boton("🔍 Buscar", v -> oyente.onBuscar()), new LayoutParams(0, (int) (40 * d), 4.4f));
        View h2 = new View(c);
        abajo.addView(h2, new LayoutParams(0, 1, 0.3f));
        TextView borrar = boton("⌫", null);
        borrar.setOnClickListener(v -> oyente.onBorrar());
        borrar.setOnLongClickListener(v -> { for (int i = 0; i < 6; i++) oyente.onBorrar(); return true; });
        abajo.addView(borrar, new LayoutParams(0, (int) (40 * d), 1.5f));
        addView(abajo, new LayoutParams(LayoutParams.MATCH_PARENT, altoBarra));

        elegir(this.recientes.trim().isEmpty() ? 1 : 0);
    }

    private TextView boton(String texto, OnClickListener l) {
        TextView t = new TextView(getContext());
        t.setText(texto);
        t.setTextSize(16);
        t.setTextColor(tema.letra);
        t.setGravity(Gravity.CENTER);
        GradientDrawable g = new GradientDrawable();
        g.setColor(tema.especial);
        g.setCornerRadius(tema.bordesDp * d);
        t.setBackground(g);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, 0);
        t.setLayoutParams(lp);
        if (l != null) t.setOnClickListener(l);
        return t;
    }

    private void elegir(int n) {
        grupo = n;
        actuales = Emojis.lista(n == 0 ? recientes : Emojis.GRUPOS[n]);
        anchos = n == Emojis.KAOMOJI;
        if (n == 0) for (String a : actuales) if (a.codePointCount(0, a.length()) > 4) anchos = true;
        grilla.setNumColumns(anchos ? 3 : 8);
        for (int i = 0; i < pestanas.getChildCount(); i++) {
            View v = pestanas.getChildAt(i);
            if (i == n) {
                GradientDrawable g = new GradientDrawable();
                g.setColor(tema.especial);
                g.setCornerRadius(tema.bordesDp * d);
                v.setBackground(g);
            } else {
                v.setBackground(null);
            }
        }
        ((BaseAdapter) grilla.getAdapter()).notifyDataSetChanged();
        grilla.setSelection(0);
    }

    private class Adaptador extends BaseAdapter {
        @Override public int getCount() { return actuales.length; }
        @Override public Object getItem(int i) { return actuales[i]; }
        @Override public long getItemId(int i) { return i; }

        @Override
        public View getView(int i, View v, ViewGroup p) {
            TextView t = v instanceof TextView ? (TextView) v : new TextView(getContext());
            t.setText(actuales[i]);
            t.setTextSize(anchos ? 15 : 26);
            t.setTextColor(tema.letra);
            t.setSingleLine(true);
            t.setGravity(Gravity.CENTER);
            t.setMinHeight((int) (44 * d));
            return t;
        }
    }
}
