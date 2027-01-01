package com.linpapeleria.calcar;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Le pasa a la web la imagen o el link que llegó por "Compartir".
@CapacitorPlugin(name = "Compartido")
public class CompartidoPlugin extends Plugin {
    @PluginMethod
    public void tomar(PluginCall call) {
        JSObject r = new JSObject();
        r.put("valor", MainActivity.tomarCompartido());
        call.resolve(r);
    }
}
