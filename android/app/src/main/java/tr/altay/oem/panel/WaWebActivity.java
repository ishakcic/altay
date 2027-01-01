package tr.altay.oem.panel;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.Scanner;

/** WhatsApp Web'i masaüstü tarayıcı kimliğiyle uygulama içinde açar. */
public class WaWebActivity extends AppCompatActivity {
    private WebView web;
    private ValueCallback<Uri[]> dosyaSonucu;

    private final ActivityResultLauncher<Intent> secici = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            r -> ver(WebChromeClient.FileChooserParams.parseResult(r.getResultCode(), r.getData())));

    private void ver(Uri[] u) {
        if (dosyaSonucu != null) dosyaSonucu.onReceiveValue(u);
        dosyaSonucu = null;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setFitsSystemWindows(true);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setUserAgentString(s.getUserAgentString()
                .replaceFirst("\\([^)]*\\)", "(Windows NT 10.0; Win64; x64)")
                .replaceAll("Version/\\S+ |Mobile ", ""));
        CookieManager.getInstance().setAcceptCookie(true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                if (url != null && url.startsWith("https://web.whatsapp.com/")) v.evaluateJavascript(uyumKodu(), null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("https".equals(u.getScheme()) && "web.whatsapp.com".equals(u.getHost())) return false;
                if ("https".equals(u.getScheme())) startActivity(new Intent(Intent.ACTION_VIEW, u));
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> sonuc, FileChooserParams p) {
                ver(null);
                dosyaSonucu = sonuc;
                if (WaWebPlugin.resim == null) { secici.launch(p.createIntent()); return true; }
                new AlertDialog.Builder(WaWebActivity.this)
                        .setTitle("Ne eklensin?")
                        .setPositiveButton("Menü görseli", (d, w) -> menuGorseli())
                        .setNegativeButton("Başka dosya", (d, w) -> secici.launch(p.createIntent()))
                        .setOnCancelListener(d -> ver(null))
                        .show();
                return true;
            }
        });
        String startUrl = getIntent().getStringExtra("url");
        if (startUrl == null || !startUrl.startsWith("https://web.whatsapp.com/")) { finish(); return; }
        web.loadUrl(startUrl);
    }

    private String uyumKodu() {
        try (InputStream in = getResources().openRawResource(R.raw.wa_uyum);
             Scanner sc = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
            return sc.next();
        } catch (Exception e) {
            return "";
        }
    }

    private void menuGorseli() {
        try {
            File f = new File(getCacheDir(), "haftalik-menu.png");
            String veri = WaWebPlugin.resim.substring(WaWebPlugin.resim.indexOf(',') + 1);
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(veri, Base64.DEFAULT)); }
            ver(new Uri[]{ FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", f) });
        } catch (Exception e) {
            ver(null);
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        ver(null);
        if (web != null) { web.stopLoading(); web.destroy(); web = null; }
        super.onDestroy();
    }
}
