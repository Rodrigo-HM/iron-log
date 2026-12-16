package com.rodrigohm.ironlog;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;

/**
 * Actualizaciones de la app desde las versiones publicadas en GitHub.
 *
 * install({ url }): descarga el APK a la caché (avisando del progreso con el
 * evento "progress"), comprueba que es Iron Log y que está firmado con la
 * misma clave que la app instalada, y abre el instalador de Android. La
 * primera vez Android pide permitir "instalar apps desconocidas" para Iron
 * Log: entonces se abre esa pantalla y se devuelve { status: "permission" }.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String ALLOWED_PREFIX = "https://github.com/Rodrigo-HM/iron-log/releases/download/";

    @PluginMethod
    public void info(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            PackageInfo pi = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            ret.put("versionName", pi.versionName);
            ret.put("versionCode", Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pi.getLongVersionCode() : pi.versionCode);
        } catch (Exception e) {
            ret.put("versionCode", 0);
        }
        ret.put("canInstall", canInstall());
        call.resolve(ret);
    }

    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith(ALLOWED_PREFIX) || !url.endsWith(".apk")) {
            call.reject("Dirección de descarga no válida");
            return;
        }
        if (!canInstall()) {
            openInstallSettings();
            JSObject ret = new JSObject();
            ret.put("status", "permission");
            call.resolve(ret);
            return;
        }
        new Thread(() -> {
            try {
                File apk = download(url);
                String problem = checkApk(apk);
                if (problem != null) {
                    apk.delete();
                    call.reject(problem, "signature");
                    return;
                }
                launchInstaller(apk);
                JSObject ret = new JSObject();
                ret.put("status", "installing");
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("No se pudo descargar la actualización: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        openInstallSettings();
        call.resolve();
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O
            || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void openInstallSettings() {
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
    }

    private File download(String url) throws Exception {
        File dir = new File(getContext().getCacheDir(), "updates");
        if (!dir.exists() && !dir.mkdirs()) throw new Exception("sin espacio en la caché");
        for (File old : dir.listFiles()) old.delete();
        File out = new File(dir, "iron-log.apk");

        HttpURLConnection conn = null;
        String current = url;
        // GitHub redirige a su almacén de archivos: se siguen las redirecciones a mano (https).
        for (int hops = 0; hops < 5; hops++) {
            conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            int code = conn.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || !loc.startsWith("https://")) throw new Exception("redirección no válida");
                current = loc;
                continue;
            }
            if (code != 200) throw new Exception("HTTP " + code);
            break;
        }
        if (conn == null) throw new Exception("sin conexión");

        long total = conn.getContentLengthLong();
        long done = 0;
        int lastPct = -1;
        try (InputStream in = conn.getInputStream(); OutputStream os = new FileOutputStream(out)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) != -1) {
                os.write(buf, 0, n);
                done += n;
                if (total > 0) {
                    int pct = (int) (done * 100 / total);
                    if (pct != lastPct) {
                        lastPct = pct;
                        JSObject p = new JSObject();
                        p.put("percent", pct);
                        notifyListeners("progress", p);
                    }
                }
            }
        } finally {
            conn.disconnect();
        }
        return out;
    }

    /** null si el APK es Iron Log firmado con la misma clave; si no, el motivo. */
    private String checkApk(File apk) {
        PackageManager pm = getContext().getPackageManager();
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;
        PackageInfo downloaded = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
        if (downloaded == null) return "El archivo descargado no es una app válida";
        if (!getContext().getPackageName().equals(downloaded.packageName)) return "El archivo descargado no es Iron Log";
        try {
            PackageInfo installed = pm.getPackageInfo(getContext().getPackageName(), flags);
            if (!Arrays.equals(certDigest(installed), certDigest(downloaded))) {
                return "Esta versión está firmada con otra clave y Android no la instalaría encima (faltan los secretos de firma en GitHub)";
            }
        } catch (Exception e) {
            return "No se pudo comprobar la firma: " + e.getMessage();
        }
        return null;
    }

    @SuppressWarnings("deprecation")
    private static byte[] certDigest(PackageInfo pi) throws Exception {
        Signature[] sigs;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            if (pi.signingInfo == null) return null;
            sigs = pi.signingInfo.getApkContentsSigners();
        } else {
            sigs = pi.signatures;
        }
        if (sigs == null || sigs.length == 0) return null;
        return MessageDigest.getInstance("SHA-256").digest(sigs[0].toByteArray());
    }

    private void launchInstaller(File apk) {
        Context ctx = getContext();
        Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
    }
}
