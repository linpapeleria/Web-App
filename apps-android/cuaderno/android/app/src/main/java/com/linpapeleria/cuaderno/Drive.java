package com.linpapeleria.cuaderno;

import android.app.Activity;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/* Permiso para Google Drive con la cuenta del celu (dentro de una app, Google no deja usar la ventana de la web).
   Pide solo drive.file: la app ve únicamente los archivos que ella misma crea.
   Google reconoce la app por su nombre de paquete y su firma (cliente "Android" en Google Cloud). */
@CapacitorPlugin(name = "Drive")
public class Drive extends Plugin {

    private static final String SCOPE = "https://www.googleapis.com/auth/drive.file";
    private ActivityResultLauncher<IntentSenderRequest> ventana;
    private PluginCall esperando;

    @Override
    public void load() {
        ventana = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::respuesta);
    }

    /* interactive: true si la persona tocó un botón (se puede mostrar la ventana de Google). */
    @PluginMethod
    public void token(PluginCall call) {
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        AuthorizationRequest pedido = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(SCOPE)))
            .build();
        Identity.getAuthorizationClient(getActivity()).authorize(pedido)
            .addOnSuccessListener(r -> {
                if (!r.hasResolution()) { entregar(call, r); return; }
                if (!interactive) { call.reject("hay que entrar", "AUTH"); return; }
                if (esperando != null) { call.reject("Ya hay una ventana de Google abierta."); return; }
                esperando = call;
                ventana.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
            })
            .addOnFailureListener(e -> call.reject("Google no dejó entrar: " + e.getMessage()));
    }

    private void respuesta(ActivityResult res) {
        PluginCall call = esperando;
        esperando = null;
        if (call == null) return;
        if (res.getResultCode() != Activity.RESULT_OK) { call.reject("Se cerró la ventana de Google antes de terminar."); return; }
        try {
            entregar(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(res.getData()));
        } catch (ApiException e) {
            call.reject("Google no dejó entrar: " + e.getMessage());
        }
    }

    private void entregar(PluginCall call, AuthorizationResult r) {
        if (r.getAccessToken() == null || !r.getGrantedScopes().contains(SCOPE)) {
            call.reject("Falta aceptar el permiso de Google Drive. Sin ese permiso no puedo guardar tus cuadernos.");
            return;
        }
        JSObject out = new JSObject();
        out.put("token", r.getAccessToken());
        call.resolve(out);
    }

    /* Borra el permiso guardado en el celu (cuando venció o al dejar de sincronizar). */
    @PluginMethod
    public void olvidar(PluginCall call) {
        String token = call.getString("token");
        if (token == null) { call.resolve(); return; }
        Identity.getAuthorizationClient(getActivity())
            .clearToken(ClearTokenRequest.builder().setToken(token).build())
            .addOnCompleteListener(t -> call.resolve());
    }
}
