package com.linpapeleria.teclado;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.InputMethodInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Pantalla de la app: activar el teclado, subir letras y elegir el diseño. */
public class Ajustes extends Activity {

    private static final int PEDIR_LETRA = 1, PEDIR_FOTO = 2, GUARDAR_COPIA = 3, CARGAR_COPIA = 4;

    private static final int[] PALETA = {
            0xFFFFFFFF, 0xFFF3EEF5, 0xFFEDE7F6, 0xFFDCD3E3, 0xFFF8BBD0, 0xFFF48FB1, 0xFFE1BEE7, 0xFFCE93D8,
            0xFF9C6ADE, 0xFF7E57C2, 0xFFB3E5FC, 0xFF81D4FA, 0xFFB2DFDB, 0xFF80CBC4, 0xFFC8E6C9, 0xFFFFF9C4,
            0xFFFFE0B2, 0xFFFFAB91, 0xFFD7CCC8, 0xFFBDBDBD, 0xFF757575, 0xFF424242, 0xFF2E2433, 0xFF000000
    };

    private SharedPreferences prefs;
    private float d;
    private LinearLayout raiz;
    private TextView estadoActivar;
    private LinearLayout listaLetras;
    private TextView letraTeclas;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = Prefs.de(this);
        d = getResources().getDisplayMetrics().density;
        armar();
        if (getIntent().getBooleanExtra("pedirCapturas", false)) pedirCapturas();
    }

    private void pedirCapturas() {
        if (Capturas.permitido(this)) {
            Toast.makeText(this, "Ya podés ver tus capturas en el portapapeles", Toast.LENGTH_SHORT).show();
            return;
        }
        requestPermissions(Capturas.permisos(), 7);
    }

    @Override
    public void onRequestPermissionsResult(int pedido, String[] permisos, int[] resultados) {
        super.onRequestPermissionsResult(pedido, permisos, resultados);
        if (pedido != 7) return;
        if (Capturas.permitido(this)) {
            Toast.makeText(this, "Listo, tus capturas aparecen en el portapapeles", Toast.LENGTH_SHORT).show();
            if (getIntent().getBooleanExtra("pedirCapturas", false)) finish();
        } else {
            Toast.makeText(this, "Sin permiso no puedo mostrar tus capturas", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        actualizarEstado();
    }

    @Override
    public void onWindowFocusChanged(boolean foco) {
        super.onWindowFocusChanged(foco);
        if (foco) actualizarEstado();
    }

    private int px(float dp) { return (int) (dp * d); }

    private void armar() {
        ScrollView sv = new ScrollView(this);
        raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setPadding(px(20), px(20), px(20), px(40));
        sv.addView(raiz);
        setContentView(sv);

        // Activar
        titulo("Activar");
        estadoActivar = texto("", 15);
        Button activar = boton("1. Activar teclado", v -> startActivity(new Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)));
        Button elegir = boton("2. Elegir teclado", v -> {
            InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (imm != null) imm.showInputMethodPicker();
        });
        raiz.addView(activar);
        raiz.addView(elegir);

        EditText prueba = new EditText(this);
        prueba.setHint("Probalo acá");
        prueba.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        prueba.setMinLines(2);
        raiz.addView(prueba, margen());

        // Tus letras
        titulo("Tus letras");
        texto("Se mandan como imagen. Acepta .ttf, .otf o el .zip de dafont.", 14);
        raiz.addView(boton("Subir letra", v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            startActivityForResult(i, PEDIR_LETRA);
        }));
        listaLetras = new LinearLayout(this);
        listaLetras.setOrientation(LinearLayout.VERTICAL);
        raiz.addView(listaLetras);
        letraTeclas = filaOpcion("Letra de las teclas", "", v -> elegirLetraTeclas());
        cargarLetras();

        // Diseño
        titulo("Diseño");
        filaColor("Fondo", Prefs.FONDO);
        filaColor("Teclas", Prefs.TECLA);
        filaColor("Teclas especiales", Prefs.ESPECIAL);
        filaColor("Letra de las teclas", Prefs.LETRA);
        filaColor("Destacado", Prefs.ACENTO);
        filaOpcion("Foto de fondo", "", v -> {
            String[] ops = {"Elegir foto", "Quitar foto"};
            new AlertDialog.Builder(this).setItems(ops, (dlg, n) -> {
                if (n == 0) {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("image/*");
                    startActivityForResult(i, PEDIR_FOTO);
                } else {
                    new File(getFilesDir(), "fondo.jpg").delete();
                    Prefs.cambio(this);
                }
            }).show();
        });
        barra("Opacidad de las teclas", Prefs.OPACIDAD, 20, 100, 100, "%");
        barra("Altura", Prefs.ALTURA, 70, 140, 100, "%");
        barra("Bordes redondeados", Prefs.BORDES, 0, 24, 8, "");

        // Imagen de frases
        titulo("Imagen de frases");
        filaColor("Color de la letra", Prefs.IMG_LETRA);
        filaColor("Fondo", Prefs.IMG_FONDO, true);

        // Escritura
        titulo("Escritura");
        interruptor("Sugerencias", Prefs.SUGERENCIAS, true);
        interruptor("Corrector automático", Prefs.AUTOCORRECCION, false);
        filaOpcion("Tus palabras", "", v -> verPalabras());
        filaOpcion("Atajos de texto", "", v -> verAtajos());
        filaOpcion("Capturas en el portapapeles", "", v -> pedirCapturas());
        filaOpcion("Guardar copia", "", v -> {
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TITLE, "teclado-copia.txt");
            startActivityForResult(i, GUARDAR_COPIA);
        });
        filaOpcion("Cargar copia", "", v -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*");
            i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"text/plain", "application/octet-stream"});
            startActivityForResult(i, CARGAR_COPIA);
        });
        TextView creditos = texto("Diccionario de español e inglés: FrequencyWords, de Hermit Dave (CC BY-SA 4.0). Nombres de emojis: Unicode CLDR.", 12);
        creditos.setTextColor(0xFF8A8090);

        // Al tocar
        titulo("Al tocar");
        interruptor("Vibrar", Prefs.VIBRAR, true);
        interruptor("Sonido", Prefs.SONIDO, false);

        actualizarEstado();
    }

    private LinearLayout.LayoutParams margen() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = px(8);
        return lp;
    }

    private void titulo(String s) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(20);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(0xFF2E2433);
        LinearLayout.LayoutParams lp = margen();
        lp.topMargin = px(26);
        raiz.addView(t, lp);
    }

    private TextView texto(String s, int tam) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(tam);
        raiz.addView(t, margen());
        return t;
    }

    private Button boton(String s, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setOnClickListener(l);
        b.setLayoutParams(margen());
        return b;
    }

    private TextView filaOpcion(String etiqueta, String valor, View.OnClickListener l) {
        LinearLayout fila = new LinearLayout(this);
        fila.setGravity(Gravity.CENTER_VERTICAL);
        fila.setPadding(0, px(10), 0, px(10));
        TextView et = new TextView(this);
        et.setText(etiqueta);
        et.setTextSize(16);
        fila.addView(et, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        TextView val = new TextView(this);
        val.setText(valor.isEmpty() ? "›" : valor);
        val.setTextSize(16);
        fila.addView(val);
        fila.setOnClickListener(l);
        raiz.addView(fila, margen());
        return val;
    }

    private void filaColor(String etiqueta, String clave) { filaColor(etiqueta, clave, false); }

    private void filaColor(String etiqueta, String clave, boolean permiteNada) {
        LinearLayout fila = new LinearLayout(this);
        fila.setGravity(Gravity.CENTER_VERTICAL);
        fila.setPadding(0, px(8), 0, px(8));
        TextView et = new TextView(this);
        et.setText(etiqueta);
        et.setTextSize(16);
        fila.addView(et, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        View muestra = new View(this);
        pintarMuestra(muestra, prefs.getInt(clave, Prefs.porDefecto(clave)));
        fila.addView(muestra, new LinearLayout.LayoutParams(px(44), px(32)));
        fila.setOnClickListener(v -> elegirColor(etiqueta, clave, permiteNada, muestra));
        raiz.addView(fila, margen());
    }

    private void pintarMuestra(View v, int color) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(px(8));
        g.setStroke(px(1), 0x33000000);
        v.setBackground(g);
    }

    private void elegirColor(String etiqueta, String clave, boolean permiteNada, View muestraFila) {
        final int[] actual = {prefs.getInt(clave, Prefs.porDefecto(clave))};
        LinearLayout caja = new LinearLayout(this);
        caja.setOrientation(LinearLayout.VERTICAL);
        caja.setPadding(px(20), px(12), px(20), px(4));

        View vista = new View(this);
        pintarMuestra(vista, actual[0]);
        caja.addView(vista, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, px(40)));

        EditText hex = new EditText(this);
        hex.setSingleLine(true);
        hex.setHint("#RRGGBB");
        hex.setText(aHex(actual[0]));
        caja.addView(hex);

        GridLayout grilla = new GridLayout(this);
        grilla.setColumnCount(6);
        for (int col : PALETA) {
            View s = new View(this);
            pintarMuestra(s, col);
            GridLayout.LayoutParams lp = new GridLayout.LayoutParams();
            lp.width = px(38);
            lp.height = px(38);
            lp.setMargins(px(3), px(3), px(3), px(3));
            s.setOnClickListener(v -> hex.setText(aHex(col)));
            grilla.addView(s, lp);
        }
        caja.addView(grilla);

        hex.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(Editable e) {
                Integer c = deHex(e.toString());
                if (c != null) { actual[0] = c; pintarMuestra(vista, c); }
            }
        });

        AlertDialog.Builder b = new AlertDialog.Builder(this)
                .setTitle(etiqueta)
                .setView(caja)
                .setPositiveButton("Listo", (dlg, n) -> {
                    prefs.edit().putInt(clave, actual[0]).apply();
                    pintarMuestra(muestraFila, actual[0]);
                    Prefs.cambio(this);
                })
                .setNegativeButton("Cancelar", null);
        if (permiteNada) {
            b.setNeutralButton("Sin fondo", (dlg, n) -> {
                prefs.edit().putInt(clave, 0).apply();
                pintarMuestra(muestraFila, 0);
                Prefs.cambio(this);
            });
        }
        b.show();
    }

    private static String aHex(int c) {
        if (Color.alpha(c) == 255) return String.format(Locale.ROOT, "#%06X", c & 0xFFFFFF);
        return String.format(Locale.ROOT, "#%08X", c);
    }

    private static Integer deHex(String s) {
        s = s.trim();
        if (!s.startsWith("#")) s = "#" + s;
        if (s.length() != 7 && s.length() != 9) return null;
        try {
            return Color.parseColor(s);
        } catch (Exception e) {
            return null;
        }
    }

    private void barra(String etiqueta, String clave, int min, int max, int defecto, String unidad) {
        TextView et = texto("", 16);
        SeekBar sb = new SeekBar(this);
        sb.setMax(max - min);
        int v0 = prefs.getInt(clave, defecto);
        sb.setProgress(v0 - min);
        et.setText(etiqueta + ": " + v0 + unidad);
        sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int p, boolean u) { et.setText(etiqueta + ": " + (p + min) + unidad); }
            @Override public void onStartTrackingTouch(SeekBar s) {}
            @Override public void onStopTrackingTouch(SeekBar s) {
                prefs.edit().putInt(clave, s.getProgress() + min).apply();
                Prefs.cambio(Ajustes.this);
            }
        });
        raiz.addView(sb, margen());
    }

    private void interruptor(String etiqueta, String clave, boolean defecto) {
        Switch s = new Switch(this);
        s.setText(etiqueta);
        s.setTextSize(16);
        s.setChecked(prefs.getBoolean(clave, defecto));
        s.setOnCheckedChangeListener((v, on) -> prefs.edit().putBoolean(clave, on).apply());
        raiz.addView(s, margen());
    }

    // ---------- Estado de activación ----------

    private void actualizarEstado() {
        if (estadoActivar == null) return;
        boolean activo = false;
        InputMethodManager imm = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (imm != null) {
            for (InputMethodInfo i : imm.getEnabledInputMethodList()) {
                if (i.getPackageName().equals(getPackageName())) activo = true;
            }
        }
        String actual = Settings.Secure.getString(getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD);
        boolean elegido = actual != null && actual.startsWith(getPackageName() + "/");
        if (elegido) estadoActivar.setText("✓ Listo, ya lo estás usando.");
        else if (activo) estadoActivar.setText("✓ Activado. Falta elegirlo.");
        else estadoActivar.setText("Todavía no está activado.");
    }

    // ---------- Letras ----------

    private void cargarLetras() {
        listaLetras.removeAllViews();
        List<File> letras = Letras.lista(this);
        if (letras.isEmpty()) {
            TextView t = new TextView(this);
            t.setText("Todavía no subiste letras.");
            t.setPadding(0, px(8), 0, px(8));
            listaLetras.addView(t);
        }
        for (File f : letras) {
            final String nombre = f.getName();
            LinearLayout fila = new LinearLayout(this);
            fila.setGravity(Gravity.CENTER_VERTICAL);
            fila.setPadding(0, px(6), 0, px(6));
            TextView muestra = new TextView(this);
            muestra.setText(Letras.nombre(nombre));
            muestra.setTextSize(22);
            Typeface tf = Letras.cargar(this, nombre);
            if (tf != null) muestra.setTypeface(tf);
            fila.addView(muestra, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            TextView quitar = new TextView(this);
            quitar.setText("✕");
            quitar.setTextSize(20);
            quitar.setPadding(px(14), px(4), px(6), px(4));
            quitar.setOnClickListener(v -> new AlertDialog.Builder(this)
                    .setMessage("¿Quitar " + Letras.nombre(nombre) + "?")
                    .setPositiveButton("Quitar", (dlg, n) -> {
                        f.delete();
                        Letras.olvidar(nombre);
                        if (nombre.equals(prefs.getString(Prefs.FUENTE, ""))) prefs.edit().putString(Prefs.FUENTE, "").apply();
                        if (nombre.equals(prefs.getString(Prefs.LETRA_TECLAS, ""))) prefs.edit().putString(Prefs.LETRA_TECLAS, "").apply();
                        Prefs.cambio(this);
                        cargarLetras();
                    })
                    .setNegativeButton("Cancelar", null).show());
            fila.addView(quitar);
            listaLetras.addView(fila);
        }
        String lt = prefs.getString(Prefs.LETRA_TECLAS, "");
        letraTeclas.setText(lt.isEmpty() ? "La del celular" : Letras.nombre(lt));
    }

    private void elegirLetraTeclas() {
        List<File> letras = Letras.lista(this);
        String[] ops = new String[letras.size() + 1];
        ops[0] = "La del celular";
        for (int i = 0; i < letras.size(); i++) ops[i + 1] = Letras.nombre(letras.get(i).getName());
        new AlertDialog.Builder(this).setTitle("Letra de las teclas").setItems(ops, (dlg, n) -> {
            prefs.edit().putString(Prefs.LETRA_TECLAS, n == 0 ? "" : letras.get(n - 1).getName()).apply();
            Prefs.cambio(this);
            cargarLetras();
        }).show();
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent datos) {
        super.onActivityResult(pedido, resultado, datos);
        if (resultado != RESULT_OK || datos == null || datos.getData() == null) return;
        Uri uri = datos.getData();
        if (pedido == PEDIR_LETRA) {
            int n;
            try {
                n = Letras.importar(this, uri);
            } catch (Exception e) {
                n = 0;
            }
            if (n == 0) Toast.makeText(this, "No encontré una letra en ese archivo", Toast.LENGTH_LONG).show();
            else Toast.makeText(this, n == 1 ? "Letra agregada" : n + " letras agregadas", Toast.LENGTH_SHORT).show();
            Prefs.cambio(this);
            cargarLetras();
        } else if (pedido == GUARDAR_COPIA) {
            try {
                guardarCopia(uri);
                Toast.makeText(this, "Copia guardada", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "No se pudo guardar la copia", Toast.LENGTH_LONG).show();
            }
        } else if (pedido == CARGAR_COPIA) {
            try {
                String r = cargarCopia(uri);
                Prefs.cambio(this);
                Toast.makeText(this, r, Toast.LENGTH_LONG).show();
            } catch (Exception e) {
                Toast.makeText(this, "No se pudo leer esa copia", Toast.LENGTH_LONG).show();
            }
        } else if (pedido == PEDIR_FOTO) {
            try {
                guardarFoto(uri);
                Prefs.cambio(this);
                Toast.makeText(this, "Foto puesta", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "No se pudo usar esa foto", Toast.LENGTH_LONG).show();
            }
        }
    }

    private void guardarFoto(Uri uri) throws Exception {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        try (InputStream in = getContentResolver().openInputStream(uri)) { BitmapFactory.decodeStream(in, null, o); }
        int escala = 1;
        while (o.outWidth / escala > 1600 || o.outHeight / escala > 1600) escala *= 2;
        BitmapFactory.Options o2 = new BitmapFactory.Options();
        o2.inSampleSize = escala;
        Bitmap bmp;
        try (InputStream in = getContentResolver().openInputStream(uri)) { bmp = BitmapFactory.decodeStream(in, null, o2); }
        if (bmp == null) throw new Exception("foto");
        try (FileOutputStream out = new FileOutputStream(new File(getFilesDir(), "fondo.jpg"))) {
            bmp.compress(Bitmap.CompressFormat.JPEG, 88, out);
        }
        bmp.recycle();
    }

    // ---------- Tus palabras ----------

    private void verPalabras() {
        Diccionario dicc = Diccionario.de(this);
        if (!dicc.listo()) {
            Toast.makeText(this, "Cargando el diccionario, probá en un momento", Toast.LENGTH_SHORT).show();
            return;
        }
        List<String> lista = dicc.propias();
        LinearLayout caja = new LinearLayout(this);
        caja.setOrientation(LinearLayout.VERTICAL);
        caja.setPadding(px(20), px(8), px(20), 0);
        EditText nueva = new EditText(this);
        nueva.setHint("Agregar palabra");
        nueva.setSingleLine(true);
        caja.addView(nueva);
        ScrollView sv = new ScrollView(this);
        LinearLayout filas = new LinearLayout(this);
        filas.setOrientation(LinearLayout.VERTICAL);
        sv.addView(filas);
        caja.addView(sv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, px(260)));
        if (lista.isEmpty()) {
            TextView t = new TextView(this);
            t.setText("Todavía no hay palabras. Se suman solas cuando escribís una dos veces.");
            t.setPadding(0, px(10), 0, px(10));
            filas.addView(t);
        }
        for (String w : lista) {
            LinearLayout fila = new LinearLayout(this);
            fila.setGravity(Gravity.CENTER_VERTICAL);
            TextView t = new TextView(this);
            t.setText(w);
            t.setTextSize(17);
            fila.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            TextView x = new TextView(this);
            x.setText("✕");
            x.setTextSize(18);
            x.setPadding(px(14), px(8), px(6), px(8));
            x.setOnClickListener(v -> { dicc.quitar(w); filas.removeView(fila); Prefs.cambio(this); });
            fila.addView(x);
            filas.addView(fila);
        }
        new AlertDialog.Builder(this)
                .setTitle("Tus palabras")
                .setView(caja)
                .setPositiveButton("Listo", (dlg, n) -> {
                    String w = nueva.getText().toString().trim();
                    if (!w.isEmpty()) {
                        for (String p : w.split("[\\s,]+")) dicc.agregar(p);
                        Prefs.cambio(this);
                    }
                })
                .show();
    }

    // ---------- Atajos de texto ----------

    private void verAtajos() {
        Map<String, String> lista = Atajos.leer(this);
        LinearLayout caja = new LinearLayout(this);
        caja.setOrientation(LinearLayout.VERTICAL);
        caja.setPadding(px(20), px(8), px(20), 0);
        EditText atajo = new EditText(this);
        atajo.setHint("Atajo (ej: lpd)");
        atajo.setSingleLine(true);
        caja.addView(atajo);
        EditText texto = new EditText(this);
        texto.setHint("Texto (ej: Lin Papelería Digital)");
        caja.addView(texto);
        ScrollView sv = new ScrollView(this);
        LinearLayout filas = new LinearLayout(this);
        filas.setOrientation(LinearLayout.VERTICAL);
        sv.addView(filas);
        caja.addView(sv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, px(220)));
        for (Map.Entry<String, String> e : lista.entrySet()) {
            LinearLayout fila = new LinearLayout(this);
            fila.setGravity(Gravity.CENTER_VERTICAL);
            TextView t = new TextView(this);
            t.setText(e.getKey() + " → " + e.getValue());
            t.setTextSize(16);
            t.setMaxLines(2);
            fila.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            TextView x = new TextView(this);
            x.setText("✕");
            x.setTextSize(18);
            x.setPadding(px(14), px(8), px(6), px(8));
            final String clave = e.getKey();
            x.setOnClickListener(v -> { Atajos.quitar(this, clave); filas.removeView(fila); Prefs.cambio(this); });
            fila.addView(x);
            filas.addView(fila);
        }
        new AlertDialog.Builder(this)
                .setTitle("Atajos de texto")
                .setView(caja)
                .setPositiveButton("Listo", (dlg, n) -> {
                    String a = Atajos.limpiarAtajo(atajo.getText().toString());
                    String t = texto.getText().toString().trim();
                    if (!a.isEmpty() && !t.isEmpty()) {
                        Atajos.agregar(this, a, t);
                        Prefs.cambio(this);
                    } else if (!atajo.getText().toString().trim().isEmpty() || !t.isEmpty()) {
                        Toast.makeText(this, "El atajo va solo con letras, y con su texto", Toast.LENGTH_LONG).show();
                    }
                })
                .show();
    }

    // ---------- Copia de tus palabras y atajos ----------

    private void guardarCopia(Uri uri) throws Exception {
        StringBuilder sb = new StringBuilder();
        sb.append("[palabras]\n");
        for (String w : Diccionario.de(this).propias()) sb.append(w).append('\n');
        sb.append("[atajos]\n");
        for (Map.Entry<String, String> e : Atajos.leer(this).entrySet()) {
            sb.append(e.getKey()).append('\t').append(e.getValue().replace("\n", "\\n")).append('\n');
        }
        try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new Exception("copia");
            out.write(sb.toString().getBytes(StandardCharsets.UTF_8));
        }
    }

    private String cargarCopia(Uri uri) throws Exception {
        Diccionario dicc = Diccionario.de(this);
        if (!dicc.listo()) return "Cargando el diccionario, probá en un momento";
        List<String> palabras = new ArrayList<>();
        Map<String, String> atajos = Atajos.leer(this);
        int atajosNuevos = 0;
        String seccion = "";
        int leidas = 0;
        try (BufferedReader r = new BufferedReader(new InputStreamReader(getContentResolver().openInputStream(uri), StandardCharsets.UTF_8))) {
            String l;
            while ((l = r.readLine()) != null && leidas++ < 20000) {
                String t = l.trim();
                if (t.equals("[palabras]") || t.equals("[atajos]")) { seccion = t; continue; }
                if (t.isEmpty()) continue;
                if (seccion.equals("[atajos]")) {
                    int tab = l.indexOf('\t');
                    if (tab <= 0) continue;
                    String a = Atajos.limpiarAtajo(l.substring(0, tab));
                    String v = l.substring(tab + 1).replace("\\n", "\n").trim();
                    if (a.isEmpty() || v.isEmpty()) continue;
                    if (!v.equals(atajos.get(a))) atajosNuevos++;
                    atajos.put(a, v);
                } else if (seccion.equals("[palabras]")) {
                    palabras.add(t);
                }
            }
        }
        if (seccion.isEmpty()) return "Ese archivo no es una copia del teclado";
        int nuevas = dicc.agregarVarias(palabras);
        Atajos.guardar(this, atajos);
        return "Listo: " + nuevas + (nuevas == 1 ? " palabra" : " palabras") + " y " + atajosNuevos + (atajosNuevos == 1 ? " atajo" : " atajos");
    }
}
