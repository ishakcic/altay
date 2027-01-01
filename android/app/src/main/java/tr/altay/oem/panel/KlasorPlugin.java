package tr.altay.oem.panel;

import android.app.Activity;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "Klasor")
public class KlasorPlugin extends Plugin {
    private SharedPreferences prefs() { return getContext().getSharedPreferences("klasor", Context.MODE_PRIVATE); }

    @PluginMethod
    public void pick(PluginCall call) {
        startActivityForResult(call, new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) { call.reject("iptal"); return; }
        Uri uri = result.getData().getData();
        if (uri == null) { call.reject("Klasör alınamadı"); return; }
        int grantedFlags = result.getData().getFlags() &
            (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        if ((grantedFlags & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == 0) {
            call.reject("Seçilen klasör yazma izni vermedi");
            return;
        }
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri, grantedFlags);
        } catch (SecurityException se) {
            call.reject("Klasör izni kalıcı olarak alınamadı");
            return;
        }
        String id = DocumentsContract.getTreeDocumentId(uri);
        String name = id.substring(id.indexOf(':') + 1);
        if (name.isEmpty()) name = id;
        prefs().edit().putString("uri", uri.toString()).putString("name", name).apply();
        JSObject r = new JSObject();
        r.put("name", name);
        call.resolve(r);
    }

    private Uri child(Uri tree, Uri parent, String name, String mime) throws Exception {
        ContentResolver cr = getContext().getContentResolver();
        Uri list = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getDocumentId(parent));
        try (Cursor c = cr.query(list, new String[]{Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            while (c != null && c.moveToNext())
                if (name.equals(c.getString(1))) return DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0));
        }
        Uri created = DocumentsContract.createDocument(cr, parent, mime, name);
        if (created == null) throw new Exception("Belge veya klasör oluşturulamadı: " + name);
        return created;
    }

    private String sanitizeName(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("[\\\\/:*?\"<>|]", "_").replace("..", "_").trim();
    }

    @PluginMethod
    public void write(PluginCall call) {
        String saved = prefs().getString("uri", null);
        if (saved == null) { call.reject("Klasör seçilmedi"); return; }
        String folder = sanitizeName(call.getString("folder"));
        String file = sanitizeName(call.getString("file"));
        String data = call.getString("data");
        if (folder.isEmpty() || file.isEmpty() || data == null) {
            call.reject("Geçersiz klasör, dosya adı veya içerik");
            return;
        }
        try {
            Uri tree = Uri.parse(saved);
            Uri dir = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
            dir = child(tree, dir, "Altay-Yedek", Document.MIME_TYPE_DIR);
            dir = child(tree, dir, folder, Document.MIME_TYPE_DIR);
            String mime = file.endsWith(".json") ? "application/json" : "application/msword";
            Uri list = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getDocumentId(dir));
            boolean exists = false;
            try (Cursor c = getContext().getContentResolver().query(list, new String[]{Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
                while (c != null && c.moveToNext()) if (file.equals(c.getString(1))) { exists = true; break; }
            }
            String finalName = file;
            if (exists) {
                int dot = file.lastIndexOf('.');
                String stem = dot > 0 ? file.substring(0, dot) : file;
                String ext = dot > 0 ? file.substring(dot) : "";
                finalName = stem + "-" + System.currentTimeMillis() + ext;
            }
            String tempName = finalName + ".tmp-" + System.currentTimeMillis();
            Uri temp = DocumentsContract.createDocument(getContext().getContentResolver(), dir, mime, tempName);
            if (temp == null) throw new Exception("Geçici yedek dosyası oluşturulamadı");
            try (OutputStream out = getContext().getContentResolver().openOutputStream(temp, "w")) {
                if (out == null) throw new Exception("Dosya akışı açılamadı");
                out.write(data.getBytes(StandardCharsets.UTF_8));
                out.flush();
            } catch (Exception writeError) {
                try { DocumentsContract.deleteDocument(getContext().getContentResolver(), temp); } catch (Exception ignored) {}
                throw writeError;
            }
            Uri renamed = DocumentsContract.renameDocument(getContext().getContentResolver(), temp, finalName);
            if (renamed == null) {
                try { DocumentsContract.deleteDocument(getContext().getContentResolver(), temp); } catch (Exception ignored) {}
                throw new Exception("Yeni yedek yazıldı ancak sağlayıcı dosya adını değiştiremedi; eski dosya değişmeden bırakıldı.");
            }
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }
}
