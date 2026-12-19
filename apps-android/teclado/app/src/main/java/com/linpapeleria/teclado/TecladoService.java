package com.linpapeleria.teclado;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.inputmethodservice.InputMethodService;
import android.media.AudioManager;
import android.net.Uri;
import android.text.InputType;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputContentInfo;
import android.view.inputmethod.InputMethodInfo;
import android.view.inputmethod.InputMethodManager;
import android.view.inputmethod.InputMethodSubtype;
import android.os.Build;
import android.os.IBinder;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

public class TecladoService extends InputMethodService implements TecladoView.Oyente {

    private static final int LETRAS = 0, SIMBOLOS = 1, SIMBOLOS2 = 2, NUMEROS = 3;

    private SharedPreferences prefs;
    private int versionArmada = -1;
    private float d;

    private FondoLayout raiz;
    private LinearLayout chips;
    private LinearLayout filaFrase;
    private TextView vistaFrase;
    private FrameLayout contenedor;
    private TecladoView teclado;
    private EmojiPanel emojis;
    private PortapapelesPanel portapapeles;
    private TecladoView.Tema tema;

    private int modo = LETRAS;
    private int mayus = 0;
    private long ultimoShift;
    private int estilo;
    private String fuente = "";
    private final StringBuilder frase = new StringBuilder();
    private boolean campoSecreto;

    // Sugerencias y corrector
    private Diccionario dicc;
    private HorizontalScrollView chipsScroll;
    private LinearLayout filaSugerencias;
    private boolean espacioAuto;
    private String[] ultimaCorreccion; // original, corregida, separador

    // Búsqueda de emojis
    private boolean buscando;
    private final StringBuilder consulta = new StringBuilder();
    private LinearLayout filaBusqueda;
    private TextView vistaConsulta;
    private LinearLayout resultados;
    private Map<String, String> atajos;

    @Override
    public void onCreate() {
        super.onCreate();
        prefs = Prefs.de(this);
        d = getResources().getDisplayMetrics().density;
        dicc = Diccionario.de(this);
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) cm.addPrimaryClipChangedListener(alCopiar);
    }

    @Override
    public void onDestroy() {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) cm.removePrimaryClipChangedListener(alCopiar);
        super.onDestroy();
    }

    /** Guarda en el historial lo que se copia, salvo lo que Android marca como privado (contraseñas). */
    private final ClipboardManager.OnPrimaryClipChangedListener alCopiar = () -> {
        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm == null || !cm.hasPrimaryClip()) return;
            ClipData clip = cm.getPrimaryClip();
            if (clip == null || clip.getItemCount() == 0) return;
            ClipDescription desc = clip.getDescription();
            if (desc != null && desc.getExtras() != null
                    && desc.getExtras().getBoolean("android.content.extra.IS_SENSITIVE", false)) return;
            if (campoSecreto) return;
            CharSequence t = clip.getItemAt(0).coerceToText(this);
            if (t != null) Portapapeles.agregar(prefs, t.toString());
        } catch (Exception ignored) {}
    };

    @Override
    public boolean onEvaluateFullscreenMode() {
        return false;
    }

    // ---------- Armado de la vista ----------

    @Override
    public View onCreateInputView() {
        versionArmada = prefs.getInt(Prefs.VERSION, 0);
        estilo = prefs.getInt(Prefs.ESTILO, 0);
        fuente = prefs.getString(Prefs.FUENTE, "");
        if (!fuente.isEmpty() && Letras.cargar(this, fuente) == null) fuente = "";

        tema = new TecladoView.Tema();
        int opacidad = prefs.getInt(Prefs.OPACIDAD, 100);
        tema.tecla = conOpacidad(Prefs.color(prefs, Prefs.TECLA), opacidad);
        tema.especial = conOpacidad(Prefs.color(prefs, Prefs.ESPECIAL), opacidad);
        tema.letra = Prefs.color(prefs, Prefs.LETRA);
        tema.acento = Prefs.color(prefs, Prefs.ACENTO);
        tema.bordesDp = prefs.getInt(Prefs.BORDES, 8);
        tema.altoTeclaDp = 52f * prefs.getInt(Prefs.ALTURA, 100) / 100f;
        tema.letraTeclas = Letras.cargar(this, prefs.getString(Prefs.LETRA_TECLAS, ""));

        raiz = new FondoLayout(this);
        Bitmap foto = null;
        File f = new File(getFilesDir(), "fondo.jpg");
        if (f.exists()) foto = BitmapFactory.decodeFile(f.getAbsolutePath());
        raiz.setFondo(Prefs.color(prefs, Prefs.FONDO), foto);

        raiz.addView(armarBarra(), new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (44 * d)));
        raiz.addView(armarFilaFrase(), new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (46 * d)));
        raiz.addView(armarFilaBusqueda(), new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (46 * d)));
        buscando = false;
        consulta.setLength(0);

        contenedor = new FrameLayout(this);
        teclado = new TecladoView(this);
        teclado.setTema(tema);
        teclado.setOyente(this);
        contenedor.addView(teclado);
        raiz.addView(contenedor, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        emojis = null;
        portapapeles = null;
        aplicarUnaMano();
        dicc.recargarPropias();
        atajos = Atajos.leer(this);
        aplicarModo();
        actualizarChips();
        actualizarFrase();
        return raiz;
    }

    private static int conOpacidad(int color, int opacidad) {
        return Color.argb(Math.round(Color.alpha(color) * opacidad / 100f), Color.red(color), Color.green(color), Color.blue(color));
    }

    private TextView botonBarra(String texto) {
        TextView t = new TextView(this);
        t.setText(texto);
        t.setTextSize(18);
        t.setTextColor(tema.letra);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private View armarBarra() {
        LinearLayout barra = new LinearLayout(this);
        barra.setGravity(Gravity.CENTER_VERTICAL);

        TextView pegar = botonBarra("📋");
        pegar.setOnClickListener(v -> { tocar(v); mostrarPortapapeles(); });
        barra.addView(pegar, new LinearLayout.LayoutParams((int) (42 * d), LinearLayout.LayoutParams.MATCH_PARENT));

        TextView mano = botonBarra("↔");
        mano.setOnClickListener(v -> {
            tocar(v);
            prefs.edit().putInt(Prefs.UNA_MANO, (prefs.getInt(Prefs.UNA_MANO, 0) + 1) % 3).apply();
            aplicarUnaMano();
        });
        barra.addView(mano, new LinearLayout.LayoutParams((int) (42 * d), LinearLayout.LayoutParams.MATCH_PARENT));

        TextView mic = botonBarra("🎤");
        mic.setOnClickListener(v -> { tocar(v); dictar(); });
        barra.addView(mic, new LinearLayout.LayoutParams((int) (42 * d), LinearLayout.LayoutParams.MATCH_PARENT));

        TextView ajustes = botonBarra("⚙");
        ajustes.setOnClickListener(v -> {
            Intent i = new Intent(this, Ajustes.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        });
        barra.addView(ajustes, new LinearLayout.LayoutParams((int) (42 * d), LinearLayout.LayoutParams.MATCH_PARENT));

        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        chips = new LinearLayout(this);
        chips.setGravity(Gravity.CENTER_VERTICAL);
        hs.addView(chips);
        barra.addView(hs, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f));
        chipsScroll = hs;

        filaSugerencias = new LinearLayout(this);
        filaSugerencias.setGravity(Gravity.CENTER_VERTICAL);
        filaSugerencias.setVisibility(View.GONE);
        barra.addView(filaSugerencias, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f));
        return barra;
    }

    private View armarFilaFrase() {
        filaFrase = new LinearLayout(this);
        filaFrase.setGravity(Gravity.CENTER_VERTICAL);
        filaFrase.setPadding((int) (6 * d), (int) (3 * d), (int) (6 * d), (int) (3 * d));

        vistaFrase = new TextView(this);
        vistaFrase.setTextSize(22);
        vistaFrase.setTextColor(tema.letra);
        vistaFrase.setHintTextColor(conOpacidad(tema.letra, 45));
        vistaFrase.setHint("Escribí tu frase");
        vistaFrase.setSingleLine(true);
        vistaFrase.setEllipsize(TextUtils.TruncateAt.START);
        vistaFrase.setGravity(Gravity.CENTER_VERTICAL);
        vistaFrase.setPadding((int) (10 * d), 0, (int) (10 * d), 0);
        GradientDrawable g = new GradientDrawable();
        g.setColor(tema.tecla);
        g.setCornerRadius(tema.bordesDp * d);
        vistaFrase.setBackground(g);
        filaFrase.addView(vistaFrase, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f));

        TextView mandar = new TextView(this);
        mandar.setText("Mandar");
        mandar.setTextSize(15);
        mandar.setTextColor(TecladoView.contraste(tema.acento));
        mandar.setGravity(Gravity.CENTER);
        mandar.setPadding((int) (14 * d), 0, (int) (14 * d), 0);
        GradientDrawable ga = new GradientDrawable();
        ga.setColor(tema.acento);
        ga.setCornerRadius(tema.bordesDp * d);
        mandar.setBackground(ga);
        mandar.setOnClickListener(v -> { tocar(v); mandarFrase(); });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.MATCH_PARENT);
        lp.leftMargin = (int) (6 * d);
        filaFrase.addView(mandar, lp);
        return filaFrase;
    }

    private View armarFilaBusqueda() {
        filaBusqueda = new LinearLayout(this);
        filaBusqueda.setGravity(Gravity.CENTER_VERTICAL);
        filaBusqueda.setPadding((int) (6 * d), (int) (3 * d), (int) (6 * d), (int) (3 * d));
        filaBusqueda.setVisibility(View.GONE);

        vistaConsulta = new TextView(this);
        vistaConsulta.setTextSize(17);
        vistaConsulta.setTextColor(tema.letra);
        vistaConsulta.setHintTextColor(conOpacidad(tema.letra, 45));
        vistaConsulta.setHint("🔍 Buscar emoji");
        vistaConsulta.setSingleLine(true);
        vistaConsulta.setEllipsize(TextUtils.TruncateAt.START);
        vistaConsulta.setGravity(Gravity.CENTER_VERTICAL);
        vistaConsulta.setPadding((int) (10 * d), 0, (int) (10 * d), 0);
        GradientDrawable g = new GradientDrawable();
        g.setColor(tema.tecla);
        g.setCornerRadius(tema.bordesDp * d);
        vistaConsulta.setBackground(g);
        filaBusqueda.addView(vistaConsulta, new LinearLayout.LayoutParams((int) (130 * d), LinearLayout.LayoutParams.MATCH_PARENT));

        HorizontalScrollView hs = new HorizontalScrollView(this);
        hs.setHorizontalScrollBarEnabled(false);
        resultados = new LinearLayout(this);
        resultados.setGravity(Gravity.CENTER_VERTICAL);
        hs.addView(resultados);
        filaBusqueda.addView(hs, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f));

        TextView cerrar = botonBarra("✕");
        cerrar.setOnClickListener(v -> { tocar(v); terminarBusqueda(true); });
        filaBusqueda.addView(cerrar, new LinearLayout.LayoutParams((int) (40 * d), LinearLayout.LayoutParams.MATCH_PARENT));
        return filaBusqueda;
    }

    private void actualizarChips() {
        if (chips == null) return;
        chips.removeAllViews();
        for (int i = 0; i < Estilos.cantidad(); i++) {
            final int n = i;
            String muestra = i == 0 ? "Abc" : Estilos.aplicar("Abc", i);
            TextView t = chip(muestra, null, estilo == i && fuente.isEmpty());
            t.setOnClickListener(v -> {
                tocar(v);
                estilo = n;
                fuente = "";
                guardarEleccion();
            });
            t.setOnLongClickListener(v -> { Toast.makeText(this, Estilos.NOMBRES[n], Toast.LENGTH_SHORT).show(); return true; });
            chips.addView(t);
            if (i == 0) {
                // tus letras van justo después de "Normal", así están a mano
                for (File f : Letras.lista(this)) {
                    final String nombre = f.getName();
                    Typeface tf = Letras.cargar(this, nombre);
                    if (tf == null) continue;
                    TextView tc = chip("Abc", tf, nombre.equals(fuente));
                    tc.setOnClickListener(v -> {
                        tocar(v);
                        fuente = nombre.equals(fuente) ? "" : nombre;
                        guardarEleccion();
                    });
                    tc.setOnLongClickListener(v -> { Toast.makeText(this, Letras.nombre(nombre), Toast.LENGTH_SHORT).show(); return true; });
                    chips.addView(tc);
                }
            }
        }
    }

    private TextView chip(String texto, Typeface tf, boolean elegido) {
        TextView t = new TextView(this);
        t.setText(texto);
        t.setTextSize(16);
        if (tf != null) t.setTypeface(tf);
        t.setGravity(Gravity.CENTER);
        t.setPadding((int) (12 * d), 0, (int) (12 * d), 0);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(16 * d);
        if (elegido) {
            g.setColor(tema.acento);
            t.setTextColor(TecladoView.contraste(tema.acento));
        } else {
            g.setColor(tema.especial);
            t.setTextColor(tema.letra);
        }
        t.setBackground(g);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, (int) (32 * d));
        lp.leftMargin = (int) (4 * d);
        lp.rightMargin = (int) (2 * d);
        t.setLayoutParams(lp);
        return t;
    }

    private void guardarEleccion() {
        prefs.edit().putInt(Prefs.ESTILO, estilo).putString(Prefs.FUENTE, fuente).apply();
        actualizarChips();
        actualizarFrase();
        actualizarEspacio();
        aplicarLetraTeclas();
        actualizarMayus();
    }

    private boolean modoFrase() {
        return !fuente.isEmpty() && !campoSecreto;
    }

    private void aplicarLetraTeclas() {
        if (teclado == null) return;
        Typeface base = Letras.cargar(this, prefs.getString(Prefs.LETRA_TECLAS, ""));
        // con una letra tuya elegida, las teclas se ven con esa letra
        tema.letraTeclas = modoFrase() ? Letras.cargar(this, fuente) : base;
        teclado.setTema(tema);
    }

    private void actualizarFrase() {
        if (filaFrase == null) return;
        filaFrase.setVisibility(modoFrase() && !buscando ? View.VISIBLE : View.GONE);
        if (modoFrase()) {
            vistaFrase.setTypeface(Letras.cargar(this, fuente));
            vistaFrase.setText(frase);
        }
    }

    private void actualizarEspacio() {
        if (teclado == null) return;
        if (modoFrase()) teclado.setEtiquetaEspacio(Letras.nombre(fuente));
        else if (estilo > 0 && !campoSecreto) teclado.setEtiquetaEspacio(Estilos.NOMBRES[estilo]);
        else teclado.setEtiquetaEspacio("");
    }

    // ---------- Ciclo del teclado ----------

    @Override
    public void onStartInputView(EditorInfo info, boolean reiniciando) {
        super.onStartInputView(info, reiniciando);
        if (prefs.getInt(Prefs.VERSION, 0) != versionArmada) {
            setInputView(onCreateInputView());
        }
        int clase = info.inputType & InputType.TYPE_MASK_CLASS;
        int variacion = info.inputType & InputType.TYPE_MASK_VARIATION;
        campoSecreto = (clase == InputType.TYPE_CLASS_TEXT && (variacion == InputType.TYPE_TEXT_VARIATION_PASSWORD
                || variacion == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                || variacion == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD))
                || (clase == InputType.TYPE_CLASS_NUMBER && variacion == InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        if (!reiniciando) {
            if (clase == InputType.TYPE_CLASS_NUMBER || clase == InputType.TYPE_CLASS_PHONE || clase == InputType.TYPE_CLASS_DATETIME) {
                modo = NUMEROS;
            } else {
                modo = LETRAS;
            }
            mayus = 0;
        }
        if (emojis != null || portapapeles != null) ocultarEmojis();
        if (buscando) terminarBusqueda(false);
        aplicarModo();
        actualizarFrase();
        actualizarEspacio();
        aplicarLetraTeclas();
        actualizarEnter(info);
        actualizarMayus();
        espacioAuto = false;
        ultimaCorreccion = null;
        actualizarSugerencias();
    }

    @Override
    public void onUpdateSelection(int oldSelStart, int oldSelEnd, int newSelStart, int newSelEnd, int cStart, int cEnd) {
        super.onUpdateSelection(oldSelStart, oldSelEnd, newSelStart, newSelEnd, cStart, cEnd);
        actualizarMayus();
        actualizarSugerencias();
    }

    private void aplicarModo() {
        if (teclado == null) return;
        boolean cambiar = shouldOfferSwitchingToNextInputMethod();
        switch (modo) {
            case SIMBOLOS: teclado.setFilas(Teclas.simbolos(cambiar)); break;
            case SIMBOLOS2: teclado.setFilas(Teclas.simbolos2(cambiar)); break;
            case NUMEROS: teclado.setFilas(Teclas.numeros(cambiar)); break;
            default: teclado.setFilas(Teclas.letras(cambiar));
        }
    }

    private void actualizarEnter(EditorInfo info) {
        if (teclado == null || info == null) return;
        String et = "⏎";
        if ((info.imeOptions & EditorInfo.IME_FLAG_NO_ENTER_ACTION) == 0) {
            switch (info.imeOptions & EditorInfo.IME_MASK_ACTION) {
                case EditorInfo.IME_ACTION_SEARCH: et = "🔍"; break;
                case EditorInfo.IME_ACTION_SEND: et = "➤"; break;
                case EditorInfo.IME_ACTION_GO: et = "➜"; break;
                case EditorInfo.IME_ACTION_NEXT: et = "⇥"; break;
                case EditorInfo.IME_ACTION_DONE: et = "✓"; break;
            }
        }
        teclado.setEtiquetaEnter(et);
    }

    private void actualizarMayus() {
        if (teclado == null) return;
        if (mayus != 2 && modo == LETRAS) {
            boolean auto;
            if (modoFrase()) {
                String s = frase.toString();
                auto = s.isEmpty() || s.endsWith(". ") || s.endsWith("? ") || s.endsWith("! ") || s.endsWith("\n");
            } else {
                InputConnection ic = getCurrentInputConnection();
                EditorInfo info = getCurrentInputEditorInfo();
                auto = ic != null && info != null && info.inputType != 0
                        && ic.getCursorCapsMode(info.inputType) != 0;
            }
            mayus = auto ? 1 : 0;
        }
        teclado.setMayus(mayus);
    }

    // ---------- Teclas ----------

    @Override
    public void onToque(Teclas.Tecla t) {
        int efecto;
        switch (t.codigo) {
            case Teclas.BORRAR: efecto = AudioManager.FX_KEYPRESS_DELETE; break;
            case Teclas.ESPACIO: efecto = AudioManager.FX_KEYPRESS_SPACEBAR; break;
            case Teclas.ENTER: efecto = AudioManager.FX_KEYPRESS_RETURN; break;
            default: efecto = AudioManager.FX_KEYPRESS_STANDARD;
        }
        sonar(efecto);
        vibrar(teclado);
    }

    private void tocar(View v) {
        sonar(AudioManager.FX_KEYPRESS_STANDARD);
        vibrar(v);
    }

    private void sonar(int efecto) {
        if (!prefs.getBoolean(Prefs.SONIDO, false)) return;
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am != null) am.playSoundEffect(efecto, 0.6f);
    }

    private void vibrar(View v) {
        if (v == null || !prefs.getBoolean(Prefs.VIBRAR, true)) return;
        v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
    }

    @Override
    public void onTecla(Teclas.Tecla t) {
        if (buscando && teclaEnBusqueda(t)) return;
        if (t.codigo != Teclas.BORRAR && t.codigo != Teclas.SHIFT) ultimaCorreccion = null;
        if (t.codigo == Teclas.BORRAR && deshacerCorreccion()) return;
        switch (t.codigo) {
            case Teclas.SHIFT: {
                long ahora = System.currentTimeMillis();
                if (mayus == 2) mayus = 0;
                else if (mayus == 1 && ahora - ultimoShift < 400) mayus = 2;
                else mayus = mayus == 0 ? 1 : 0;
                ultimoShift = ahora;
                teclado.setMayus(mayus);
                return;
            }
            case Teclas.BORRAR: borrar(); return;
            case Teclas.SIMBOLOS: modo = SIMBOLOS; aplicarModo(); actualizarMayus(); return;
            case Teclas.SIMBOLOS2: modo = SIMBOLOS2; aplicarModo(); return;
            case Teclas.LETRAS: modo = LETRAS; aplicarModo(); actualizarMayus(); return;
            case Teclas.ENTER: enter(); return;
            case Teclas.CAMBIAR: switchToNextInputMethod(false); return;
            case Teclas.EMOJI: mostrarEmojis(); return;
        }
        if (t.texto != null) {
            String s = t.texto;
            if (mayus > 0 && modo == LETRAS) s = s.toUpperCase();
            if (esSeparador(s)) {
                if (espacioAuto && esPuntuacion(s) && quitarEspacioAntes()) {
                    escribir(s + " ");
                    espacioAuto = true;
                    if (mayus == 1) mayus = 0;
                    actualizarMayus();
                    return;
                }
                corregirPalabra(s);
            }
            espacioAuto = false;
            escribir(s);
            if (mayus == 1) mayus = 0;
            // después de escribir un espacio tras un símbolo, vuelve a las letras
            if (t.codigo == Teclas.ESPACIO && (modo == SIMBOLOS || modo == SIMBOLOS2)) {
                modo = LETRAS;
                aplicarModo();
            }
            actualizarMayus();
        }
    }

    @Override
    public void onTexto(String s) {
        if (buscando) { consulta.append(s); actualizarBusqueda(); return; }
        ultimaCorreccion = null;
        espacioAuto = false;
        if (mayus > 0 && modo == LETRAS) s = s.toUpperCase();
        escribir(s);
        if (mayus == 1) mayus = 0;
        actualizarMayus();
    }

    private void escribir(String s) {
        if (modoFrase()) {
            frase.append(s);
            actualizarFrase();
            return;
        }
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return;
        if (estilo > 0 && !campoSecreto) s = Estilos.aplicar(s, estilo);
        ic.commitText(s, 1);
    }

    private void borrar() {
        if (modoFrase()) {
            if (frase.length() > 0) {
                int fin = frase.length();
                frase.delete(inicioUltimo(frase.toString()), fin);
                actualizarFrase();
                actualizarMayus();
            }
            return;
        }
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return;
        CharSequence sel = ic.getSelectedText(0);
        if (sel != null && sel.length() > 0) {
            ic.commitText("", 1);
            return;
        }
        CharSequence antes = ic.getTextBeforeCursor(32, 0);
        if (antes == null || antes.length() == 0) {
            sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL);
            return;
        }
        String s = antes.toString();
        ic.deleteSurroundingText(s.length() - inicioUltimo(s), 0);
    }

    /** Dónde empieza el último carácter visible (una letra decorada con tilde o un emoji cuentan como uno). */
    private static int inicioUltimo(String s) {
        android.icu.text.BreakIterator bi = android.icu.text.BreakIterator.getCharacterInstance();
        bi.setText(s);
        int p = bi.preceding(s.length());
        return p == android.icu.text.BreakIterator.DONE ? Math.max(0, s.length() - 1) : p;
    }

    private void enter() {
        ultimaCorreccion = null;
        espacioAuto = false;
        if (modoFrase()) {
            frase.append('\n');
            actualizarFrase();
            actualizarMayus();
            return;
        }
        InputConnection ic = getCurrentInputConnection();
        EditorInfo info = getCurrentInputEditorInfo();
        if (ic == null) return;
        if (info != null && (info.imeOptions & EditorInfo.IME_FLAG_NO_ENTER_ACTION) == 0) {
            int accion = info.imeOptions & EditorInfo.IME_MASK_ACTION;
            if (accion != EditorInfo.IME_ACTION_NONE && accion != EditorInfo.IME_ACTION_UNSPECIFIED) {
                ic.performEditorAction(accion);
                return;
            }
        }
        sendKeyChar('\n');
    }

    @Override
    public void onCursor(int direccion) {
        if (modoFrase()) return;
        sendDownUpKeyEvents(direccion < 0 ? KeyEvent.KEYCODE_DPAD_LEFT : KeyEvent.KEYCODE_DPAD_RIGHT);
        vibrar(teclado);
    }

    @Override
    public void onEspacioLargo() {
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) imm.showInputMethodPicker();
    }

    // ---------- Emojis ----------

    private void mostrarEmojis() {
        if (emojis != null) { ocultarEmojis(); return; }
        if (portapapeles != null) ocultarEmojis();
        int alto = teclado.getHeight() > 0 ? teclado.getHeight() : (int) (4 * tema.altoTeclaDp * d);
        emojis = new EmojiPanel(this, alto, tema, prefs.getString(Prefs.RECIENTES, ""), new EmojiPanel.Oyente() {
            @Override public void onEmoji(String e) { escribirEmoji(e); }
            @Override public void onVolver() { ocultarEmojis(); }
            @Override public void onBorrar() { borrar(); }
            @Override public void onBuscar() { empezarBusqueda(); }
        });
        teclado.setVisibility(View.GONE);
        contenedor.addView(emojis, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, alto));
    }

    private void ocultarEmojis() {
        if (emojis != null) contenedor.removeView(emojis);
        if (portapapeles != null) contenedor.removeView(portapapeles);
        emojis = null;
        portapapeles = null;
        if (teclado != null) teclado.setVisibility(View.VISIBLE);
    }

    private void escribirEmoji(String e) {
        // con una frase escrita, el emoji va dentro de la imagen; si no, sale como emoji común
        if (modoFrase() && !frase.toString().trim().isEmpty()) {
            frase.append(e);
            actualizarFrase();
        } else {
            InputConnection ic = getCurrentInputConnection();
            if (ic != null) ic.commitText(e, 1);
        }
        List<String> rec = new ArrayList<>(Arrays.asList(Emojis.lista(prefs.getString(Prefs.RECIENTES, ""))));
        rec.remove(e);
        rec.add(0, e);
        while (rec.size() > 32) rec.remove(rec.size() - 1);
        prefs.edit().putString(Prefs.RECIENTES, TextUtils.join("\n", rec) + "\n").apply();
    }

    // ---------- Búsqueda de emojis ----------

    private void empezarBusqueda() {
        ocultarEmojis();
        buscando = true;
        consulta.setLength(0);
        modo = LETRAS;
        mayus = 0;
        aplicarModo();
        teclado.setMayus(0);
        filaFrase.setVisibility(View.GONE);
        filaBusqueda.setVisibility(View.VISIBLE);
        mostrarChips();
        actualizarBusqueda();
    }

    private void terminarBusqueda(boolean volverAEmojis) {
        buscando = false;
        consulta.setLength(0);
        if (filaBusqueda != null) filaBusqueda.setVisibility(View.GONE);
        actualizarFrase();
        actualizarMayus();
        if (volverAEmojis) mostrarEmojis();
    }

    /** Mientras buscás, lo que tipeás va a la búsqueda y no a la app. */
    private boolean teclaEnBusqueda(Teclas.Tecla t) {
        switch (t.codigo) {
            case Teclas.SHIFT: return false;
            case Teclas.SIMBOLOS: case Teclas.SIMBOLOS2: case Teclas.LETRAS: return false;
            case Teclas.BORRAR:
                if (consulta.length() > 0) consulta.delete(inicioUltimo(consulta.toString()), consulta.length());
                actualizarBusqueda();
                return true;
            case Teclas.ENTER: terminarBusqueda(false); return true;
            case Teclas.EMOJI: terminarBusqueda(true); return true;
            case Teclas.CAMBIAR: terminarBusqueda(false); return false;
        }
        if (t.texto != null) {
            consulta.append(t.texto);
            actualizarBusqueda();
            return true;
        }
        return false;
    }

    private void actualizarBusqueda() {
        if (vistaConsulta == null) return;
        vistaConsulta.setText(consulta);
        resultados.removeAllViews();
        String q = consulta.toString().trim();
        List<String> lista = q.isEmpty() ? new ArrayList<>() : EmojiBuscador.de(this).buscar(q, 60);
        if (!q.isEmpty() && lista.isEmpty()) {
            TextView nada = new TextView(this);
            nada.setText("Sin resultados");
            nada.setTextColor(conOpacidad(tema.letra, 60));
            nada.setTextSize(14);
            nada.setPadding((int) (10 * d), 0, 0, 0);
            resultados.addView(nada);
            return;
        }
        for (String e : lista) {
            TextView t = new TextView(this);
            t.setText(e);
            t.setTextSize(24);
            t.setGravity(Gravity.CENTER);
            t.setOnClickListener(v -> { tocar(v); escribirEmoji(e); });
            resultados.addView(t, new LinearLayout.LayoutParams((int) (44 * d), LinearLayout.LayoutParams.MATCH_PARENT));
        }
    }

    // ---------- Dictado por voz ----------

    /** Pasa al dictado por voz (el de Google u otro instalado) y después vuelve solo. */
    private void dictar() {
        InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm == null) return;
        for (InputMethodInfo info : imm.getEnabledInputMethodList()) {
            if (info.getPackageName().equals(getPackageName())) continue;
            List<InputMethodSubtype> subs = new ArrayList<>(imm.getEnabledInputMethodSubtypeList(info, true));
            if (subs.isEmpty()) for (int i = 0; i < info.getSubtypeCount(); i++) subs.add(info.getSubtypeAt(i));
            for (InputMethodSubtype st : subs) {
                if (!"voice".equals(st.getMode())) continue;
                try {
                    if (Build.VERSION.SDK_INT >= 28) {
                        switchInputMethod(info.getId(), st);
                    } else {
                        IBinder token = getWindow().getWindow() != null ? getWindow().getWindow().getAttributes().token : null;
                        if (token == null) continue;
                        imm.setInputMethodAndSubtype(token, info.getId(), st);
                    }
                    return;
                } catch (Exception ignored) {}
            }
        }
        Toast.makeText(this, "Activá el dictado por voz de Google en los teclados del celu", Toast.LENGTH_LONG).show();
    }

    // ---------- Frase como imagen ----------

    private void mandarFrase() {
        String texto = frase.toString().trim();
        if (texto.isEmpty()) return;
        Typeface tf = Letras.cargar(this, fuente);
        if (tf == null) return;
        File archivo;
        try {
            archivo = dibujarFrase(texto, tf);
        } catch (Exception e) {
            Toast.makeText(this, "No se pudo armar la imagen", Toast.LENGTH_SHORT).show();
            return;
        }
        Uri uri = ImagenProvider.uriDe(archivo);
        InputConnection ic = getCurrentInputConnection();
        EditorInfo info = getCurrentInputEditorInfo();
        boolean enviado = false;
        if (ic != null && info != null && aceptaImagen(info)) {
            InputContentInfo contenido = new InputContentInfo(uri,
                    new ClipDescription("Frase", new String[]{"image/png"}));
            enviado = ic.commitContent(contenido, InputConnection.INPUT_CONTENT_GRANT_READ_URI_PERMISSION, null);
        }
        if (!enviado) enviado = compartir(uri, info);
        if (enviado) {
            frase.setLength(0);
            actualizarFrase();
            actualizarMayus();
        }
    }

    private static boolean aceptaImagen(EditorInfo info) {
        String[] tipos = info.contentMimeTypes;
        if (tipos == null) return false;
        for (String t : tipos) {
            if (ClipDescription.compareMimeTypes("image/png", t)) return true;
        }
        return false;
    }

    /** Si la app no acepta imágenes desde el teclado, la abre con "Compartir". */
    private boolean compartir(Uri uri, EditorInfo info) {
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("image/png");
        i.putExtra(Intent.EXTRA_STREAM, uri);
        i.setClipData(ClipData.newUri(getContentResolver(), "Frase", uri));
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (info != null && info.packageName != null && !info.packageName.equals(getPackageName())) {
                Intent directo = new Intent(i).setPackage(info.packageName);
                if (directo.resolveActivity(getPackageManager()) != null) {
                    startActivity(directo);
                    return true;
                }
            }
            Intent elegir = Intent.createChooser(i, "Mandar frase");
            elegir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(elegir);
            return true;
        } catch (Exception e) {
            Toast.makeText(this, "Esta app no acepta imágenes", Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    private File dibujarFrase(String texto, Typeface tf) throws Exception {
        TextPaint p = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
        p.setTypeface(tf);
        p.setTextSize(110);
        p.setColor(Prefs.color(prefs, Prefs.IMG_LETRA));
        int anchoMax = 1000;
        float ancho = 0;
        for (String linea : texto.split("\n")) ancho = Math.max(ancho, p.measureText(linea));
        int anchoTexto = (int) Math.min(Math.ceil(ancho), anchoMax);
        anchoTexto = Math.max(anchoTexto, 10);
        StaticLayout sl = StaticLayout.Builder.obtain(texto, 0, texto.length(), p, anchoTexto)
                .setAlignment(Layout.Alignment.ALIGN_CENTER)
                .setIncludePad(true)
                .build();
        int margen = 60;
        int w = anchoTexto + margen * 2;
        int h = sl.getHeight() + margen * 2;
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        int fondo = prefs.getInt(Prefs.IMG_FONDO, Prefs.porDefecto(Prefs.IMG_FONDO));
        if (fondo != 0) c.drawColor(fondo);
        c.translate(margen, margen);
        sl.draw(c);

        File carpeta = ImagenProvider.carpeta(this);
        File[] viejos = carpeta.listFiles();
        if (viejos != null && viejos.length > 20) {
            Arrays.sort(viejos, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
            for (int i = 0; i < viejos.length - 20; i++) viejos[i].delete();
        }
        File f = new File(carpeta, "frase-" + System.currentTimeMillis() + ".png");
        try (FileOutputStream out = new FileOutputStream(f)) {
            bmp.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
        bmp.recycle();
        return f;
    }

    // ---------- Sugerencias, corrector y diccionario personal ----------

    private boolean sugerenciasActivas() {
        return prefs.getBoolean(Prefs.SUGERENCIAS, true) && campoApto();
    }

    /** Un campo de texto común, donde tiene sentido sugerir (no contraseñas, mails ni direcciones). */
    private boolean campoApto() {
        if (campoSecreto || estilo > 0 || modoFrase() || buscando) return false;
        EditorInfo info = getCurrentInputEditorInfo();
        if (info == null) return false;
        int clase = info.inputType & InputType.TYPE_MASK_CLASS;
        int variacion = info.inputType & InputType.TYPE_MASK_VARIATION;
        if (clase != InputType.TYPE_CLASS_TEXT) return false;
        if ((info.inputType & InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS) != 0) return false;
        return variacion != InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
                && variacion != InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS
                && variacion != InputType.TYPE_TEXT_VARIATION_URI
                && variacion != InputType.TYPE_TEXT_VARIATION_FILTER;
    }

    private static boolean esLetraDePalabra(int c) {
        return Character.isLetter(c) || c == '\'';
    }

    /** La palabra que está justo antes del cursor, o "" si el cursor está en el medio de una palabra. */
    private String leerPalabra() {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return "";
        CharSequence despues = ic.getTextAfterCursor(1, 0);
        if (despues != null && despues.length() > 0 && esLetraDePalabra(despues.charAt(0))) return "";
        CharSequence antes = ic.getTextBeforeCursor(48, 0);
        if (antes == null) return "";
        String s = antes.toString();
        int i = s.length();
        while (i > 0) {
            int c = s.codePointBefore(i);
            if (!esLetraDePalabra(c)) break;
            i -= Character.charCount(c);
        }
        String w = s.substring(i);
        while (w.startsWith("'")) w = w.substring(1);
        return w;
    }

    private static boolean esSeparador(String s) {
        return s.equals(" ") || esPuntuacion(s);
    }

    private static boolean esPuntuacion(String s) {
        return s.length() == 1 && ".,;:!?".contains(s);
    }

    private boolean quitarEspacioAntes() {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return false;
        CharSequence a = ic.getTextBeforeCursor(1, 0);
        if (a == null || !a.toString().equals(" ")) return false;
        ic.deleteSurroundingText(1, 0);
        return true;
    }

    /** Al terminar una palabra: la corrige si hace falta, o la cuenta para aprenderla. */
    private void corregirPalabra(String separador) {
        if (!sugerenciasActivas()) return;
        String w = leerPalabra();
        if (w.isEmpty()) return;
        String c = prefs.getBoolean(Prefs.AUTOCORRECCION, false) ? dicc.corregir(w) : null;
        InputConnection ic = getCurrentInputConnection();
        if (c != null && !c.equals(w) && ic != null) {
            ic.beginBatchEdit();
            ic.deleteSurroundingText(w.length(), 0);
            ic.commitText(c, 1);
            ic.endBatchEdit();
            ultimaCorreccion = new String[]{w, c, separador};
        } else if (dicc.listo()) {
            dicc.contar(w, prefs);
        }
    }

    /** Borrar justo después de una corrección vuelve a lo que habías escrito, y aprende esa palabra. */
    private boolean deshacerCorreccion() {
        String[] u = ultimaCorreccion;
        ultimaCorreccion = null;
        if (u == null || modoFrase()) return false;
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return false;
        String esperado = u[1] + u[2];
        CharSequence antes = ic.getTextBeforeCursor(esperado.length(), 0);
        if (antes == null || !antes.toString().equals(esperado)) return false;
        ic.beginBatchEdit();
        ic.deleteSurroundingText(esperado.length(), 0);
        ic.commitText(u[0], 1);
        ic.endBatchEdit();
        dicc.agregar(u[0]);
        return true;
    }

    private void mostrarChips() {
        if (chipsScroll == null) return;
        chipsScroll.setVisibility(View.VISIBLE);
        filaSugerencias.setVisibility(View.GONE);
    }

    private void actualizarSugerencias() {
        if (filaSugerencias == null) return;
        if (!campoApto() || emojis != null || portapapeles != null) { mostrarChips(); return; }
        String w = leerPalabra();
        if (w.isEmpty()) { mostrarChips(); return; }
        boolean conSugerencias = sugerenciasActivas();
        String atajo = atajos == null ? null : Atajos.buscar(atajos, w);
        List<String> mostrar = new ArrayList<>();
        if (atajo != null) mostrar.add(atajo);
        if (conSugerencias) {
            List<String> sug = dicc.sugerir(w);
            boolean conocida = dicc.conoce(w);
            if (!conocida && atajo == null) mostrar.add("\u201C" + w + "\u201D");
            for (String x : sug) {
                if (mostrar.size() >= 3) break;
                if (!mostrar.contains(x)) mostrar.add(x);
            }
        }
        String emoji = conSugerencias ? EmojiBuscador.de(this).exacto(w) : null;
        if (mostrar.isEmpty() && emoji == null) { mostrarChips(); return; }
        filaSugerencias.removeAllViews();
        for (int i = 0; i < mostrar.size(); i++) {
            final String texto = mostrar.get(i);
            final boolean literal = texto.startsWith("\u201C");
            final boolean esAtajo = atajo != null && i == 0;
            final String palabra = literal ? w : texto;
            TextView t = new TextView(this);
            t.setText(texto);
            t.setTextSize(17);
            t.setTextColor(tema.letra);
            t.setGravity(Gravity.CENTER);
            t.setSingleLine(true);
            t.setEllipsize(TextUtils.TruncateAt.END);
            if (esAtajo || (atajo == null && i == (mostrar.size() > 1 && mostrar.get(0).startsWith("\u201C") ? 1 : 0))) t.setTypeface(Typeface.DEFAULT_BOLD);
            t.setOnClickListener(v -> { tocar(v); elegirSugerencia(palabra, literal); });
            t.setOnLongClickListener(v -> {
                if (esAtajo) return true;
                if (dicc.esPropia(palabra)) {
                    dicc.quitar(palabra);
                    Toast.makeText(this, "Quitada de tus palabras", Toast.LENGTH_SHORT).show();
                    actualizarSugerencias();
                }
                return true;
            });
            filaSugerencias.addView(t, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f));
        }
        if (emoji != null) {
            TextView te = new TextView(this);
            te.setText(emoji);
            te.setTextSize(20);
            te.setGravity(Gravity.CENTER);
            te.setOnClickListener(v -> { tocar(v); ponerEmojiDespues(emoji); });
            filaSugerencias.addView(te, new LinearLayout.LayoutParams((int) (44 * d), LinearLayout.LayoutParams.MATCH_PARENT));
        }
        chipsScroll.setVisibility(View.GONE);
        filaSugerencias.setVisibility(View.VISIBLE);
    }

    private void elegirSugerencia(String palabra, boolean literal) {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return;
        String w = leerPalabra();
        ic.beginBatchEdit();
        if (!w.isEmpty()) ic.deleteSurroundingText(w.length(), 0);
        ic.commitText(palabra + " ", 1);
        ic.endBatchEdit();
        if (literal) dicc.agregar(palabra);
        espacioAuto = true;
        ultimaCorreccion = null;
        if (mayus == 1) mayus = 0;
        actualizarMayus();
    }

    /** Deja la palabra y le agrega el emoji al lado: "gato 🐱". */
    private void ponerEmojiDespues(String emoji) {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return;
        ic.commitText(" " + emoji + " ", 1);
        espacioAuto = true;
        ultimaCorreccion = null;
        List<String> rec = new ArrayList<>(Arrays.asList(Emojis.lista(prefs.getString(Prefs.RECIENTES, ""))));
        rec.remove(emoji);
        rec.add(0, emoji);
        while (rec.size() > 32) rec.remove(rec.size() - 1);
        prefs.edit().putString(Prefs.RECIENTES, TextUtils.join("\n", rec) + "\n").apply();
    }

    // ---------- Portapapeles y modo a una mano ----------

    private void mostrarPortapapeles() {
        if (portapapeles != null) { ocultarEmojis(); return; }
        if (emojis != null) ocultarEmojis();
        int alto = teclado.getHeight() > 0 ? teclado.getHeight() : (int) (4 * tema.altoTeclaDp * d);
        portapapeles = new PortapapelesPanel(this, alto, tema, prefs, new PortapapelesPanel.Oyente() {
            @Override public void onPegar(String texto) { pegarTexto(texto); }
            @Override public void onVolver() { ocultarEmojis(); }
        });
        teclado.setVisibility(View.GONE);
        contenedor.addView(portapapeles, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, alto));
        mostrarChips();
    }

    private void pegarTexto(String texto) {
        if (modoFrase()) {
            frase.append(texto);
            actualizarFrase();
        } else {
            InputConnection ic = getCurrentInputConnection();
            if (ic != null) ic.commitText(texto, 1);
        }
    }

    /** Achica el teclado hacia un costado para escribir con una mano. */
    private void aplicarUnaMano() {
        if (contenedor == null) return;
        int modoMano = prefs.getInt(Prefs.UNA_MANO, 0);
        int ancho = getResources().getDisplayMetrics().widthPixels;
        int hueco = modoMano == 0 ? 0 : (int) (ancho * 0.18f);
        contenedor.setPadding(modoMano == 1 ? hueco : 0, 0, modoMano == 2 ? hueco : 0, 0);
    }
}
