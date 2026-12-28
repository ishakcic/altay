package tr.altay.oem.panel;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;

@CapacitorPlugin(name = "GDriveAuth")
public class GDriveAuthPlugin extends Plugin {
    private static final String REDIRECT_URI = "tr.altay.oem.panel:/oauth2redirect";
    private static final String SCOPE = "https://www.googleapis.com/auth/drive.file";

    private static PluginCall pendingCall;
    private static String pendingVerifier;
    private static String pendingState;
    private static String pendingClientId;

    private static String b64Url(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }

    @PluginMethod
    public void auth(PluginCall call) {
        String clientId = call.getString("clientId", "").trim();
        if (clientId.isEmpty()) {
            call.reject("Google Cloud OAuth Client ID boş olamaz.");
            return;
        }
        try {
            SecureRandom sr = new SecureRandom();
            byte[] vBytes = new byte[48];
            sr.nextBytes(vBytes);
            String verifier = b64Url(vBytes);

            byte[] sBytes = new byte[24];
            sr.nextBytes(sBytes);
            String state = b64Url(sBytes);

            MessageDigest md = MessageDigest.getInstance("SHA-256");
            String challenge = b64Url(md.digest(verifier.getBytes(StandardCharsets.US_ASCII)));

            if (pendingCall != null) {
                try { pendingCall.reject("Yeni giriş başlatıldı."); } catch (Exception ignored) {}
            }
            pendingCall = call;
            pendingVerifier = verifier;
            pendingState = state;
            pendingClientId = clientId;

            Uri authUri = Uri.parse("https://accounts.google.com/o/oauth2/v2/auth")
                .buildUpon()
                .appendQueryParameter("client_id", clientId)
                .appendQueryParameter("redirect_uri", REDIRECT_URI)
                .appendQueryParameter("response_type", "code")
                .appendQueryParameter("scope", SCOPE)
                .appendQueryParameter("access_type", "offline")
                .appendQueryParameter("prompt", "consent")
                .appendQueryParameter("state", state)
                .appendQueryParameter("code_challenge", challenge)
                .appendQueryParameter("code_challenge_method", "S256")
                .build();

            Intent intent = new Intent(Intent.ACTION_VIEW, authUri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        } catch (Exception e) {
            clearPending();
            call.reject("Google giriş başlatılamadı: " + e.getMessage());
        }
    }

    public static void handleRedirect(Uri uri) {
        if (uri == null || pendingCall == null) return;
        if (!"tr.altay.oem.panel".equals(uri.getScheme()) || !"/oauth2redirect".equals(uri.getPath())) return;

        final PluginCall call = pendingCall;
        final String verifier = pendingVerifier;
        final String expectedState = pendingState;
        final String clientId = pendingClientId;
        clearPending();

        String err = uri.getQueryParameter("error");
        if (err != null && !err.isEmpty()) {
            call.reject("Google izni reddedildi: " + err);
            return;
        }
        String code = uri.getQueryParameter("code");
        String state = uri.getQueryParameter("state");
        if (code == null || code.isEmpty() || expectedState == null || !expectedState.equals(state)) {
            call.reject("Geçersiz OAuth yanıtı.");
            return;
        }

        new Thread(() -> {
            try {
                String form = "client_id=" + enc(clientId)
                    + "&code=" + enc(code)
                    + "&code_verifier=" + enc(verifier)
                    + "&grant_type=authorization_code"
                    + "&redirect_uri=" + enc(REDIRECT_URI);
                JSONObject json = postForm("https://oauth2.googleapis.com/token", form);
                if (!json.has("access_token")) {
                    call.reject(json.optString("error_description", json.optString("error", "Token alınamadı.")));
                    return;
                }
                JSObject res = new JSObject();
                res.put("access_token", json.optString("access_token", ""));
                res.put("refresh_token", json.optString("refresh_token", ""));
                res.put("expires_in", json.optInt("expires_in", 3600));
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Token hatası: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void refresh(PluginCall call) {
        String clientId = call.getString("clientId", "").trim();
        String refreshToken = call.getString("refreshToken", "").trim();
        if (clientId.isEmpty() || refreshToken.isEmpty()) {
            call.reject("Client ID ve refresh token gerekli.");
            return;
        }
        new Thread(() -> {
            try {
                String form = "client_id=" + enc(clientId)
                    + "&refresh_token=" + enc(refreshToken)
                    + "&grant_type=refresh_token";
                JSONObject json = postForm("https://oauth2.googleapis.com/token", form);
                if (!json.has("access_token")) {
                    call.reject(json.optString("error_description", json.optString("error", "Token yenilenemedi.")));
                    return;
                }
                JSObject res = new JSObject();
                res.put("access_token", json.optString("access_token", ""));
                res.put("expires_in", json.optInt("expires_in", 3600));
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Token yenileme hatası: " + e.getMessage());
            }
        }).start();
    }

    private static void clearPending() {
        pendingCall = null;
        pendingVerifier = null;
        pendingState = null;
        pendingClientId = null;
    }

    private static String enc(String v) throws Exception {
        return URLEncoder.encode(v == null ? "" : v, "UTF-8");
    }

    private static JSONObject postForm(String urlStr, String formBody) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod("POST");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(15000);
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        try (OutputStream os = conn.getOutputStream()) {
            os.write(formBody.getBytes(StandardCharsets.UTF_8));
        }
        int status = conn.getResponseCode();
        InputStream is = status >= 200 && status < 300 ? conn.getInputStream() : conn.getErrorStream();
        StringBuilder sb = new StringBuilder();
        if (is != null) {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
            }
        }
        conn.disconnect();
        return new JSONObject(sb.length() > 0 ? sb.toString() : "{}");
    }
}
