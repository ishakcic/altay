package tr.altay.oem.panel;

import android.content.Intent;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WaWeb")
public class WaWebPlugin extends Plugin {
    // Görsel Intent sınırını aşabileceği için bellekte taşınır
    static String resim;

    @PluginMethod
    public void ac(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://web.whatsapp.com/")) { call.reject("Geçersiz adres"); return; }
        resim = call.getString("resim");
        getActivity().startActivity(new Intent(getContext(), WaWebActivity.class).putExtra("url", url));
        call.resolve();
    }
}
