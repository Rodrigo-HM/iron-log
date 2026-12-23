package com.rodrigohm.ironlog;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Guarda un archivo de texto en Descargas (la copia de seguridad).
 * save({ name, text, type }). No necesita permisos desde Android 10.
 */
@CapacitorPlugin(name = "FileSaver")
public class FileSaverPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("text");
        if (name == null || text == null) {
            call.reject("Falta el nombre o el contenido");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Hace falta Android 10 o posterior. Expórtala desde la web");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, name);
        values.put(MediaStore.Downloads.MIME_TYPE, call.getString("type", "application/json"));
        values.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = null;
        try {
            uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IOException("Android no deja crear el archivo");
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("Android no deja escribir el archivo");
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
            call.resolve();
        } catch (Exception e) {
            // Un archivo a medias no puede quedarse como si fuera una copia buena.
            if (uri != null) resolver.delete(uri, null, null);
            call.reject(e.getMessage() != null ? e.getMessage() : "No se ha podido guardar", e);
        }
    }
}
