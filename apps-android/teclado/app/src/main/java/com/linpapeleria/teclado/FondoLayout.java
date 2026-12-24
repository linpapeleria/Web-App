package com.linpapeleria.teclado;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.widget.LinearLayout;

/** Contenedor del teclado: color de fondo o una foto recortada para llenar. */
class FondoLayout extends LinearLayout {
    private Bitmap foto;
    private int color;
    private final Paint p = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Rect origen = new Rect();
    private final Rect destino = new Rect();

    FondoLayout(Context c) {
        super(c);
        setOrientation(VERTICAL);
        setWillNotDraw(false);
    }

    void setFondo(int color, Bitmap foto) {
        this.color = color;
        this.foto = foto;
        invalidate();
    }

    @Override
    protected void onDraw(Canvas c) {
        c.drawColor(color);
        if (foto == null) return;
        int w = getWidth(), h = getHeight();
        if (w == 0 || h == 0) return;
        float escala = Math.max((float) w / foto.getWidth(), (float) h / foto.getHeight());
        int sw = (int) (w / escala), sh = (int) (h / escala);
        int x = (foto.getWidth() - sw) / 2, y = (foto.getHeight() - sh) / 2;
        origen.set(x, y, x + sw, y + sh);
        destino.set(0, 0, w, h);
        c.drawBitmap(foto, origen, destino, p);
    }
}
