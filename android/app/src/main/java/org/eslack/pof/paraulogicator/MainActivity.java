package org.eslack.pof.paraulogicator;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final String GAME = "https://www.vilaweb.cat/paraulogic/";
    private WebView web;
    private String script;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        script = "(function(){" + asset("core.js") + "\n" + asset("inject.js") + "})()";

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // el joc hi desa les paraules trobades
        settings.setAllowFileAccess(false);
        web.addJavascriptInterface(new Share(), "Android");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            // S'injecta tan aviat com es pot; inject.js s'encarrega de no executar-se dos cops.
            @Override public void onPageCommitVisible(WebView v, String url) { inject(url); }
            @Override public void onPageFinished(WebView v, String url) { inject(url); }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost();
                boolean vilaweb = host != null && (host.equals("vilaweb.cat") || host.endsWith(".vilaweb.cat"));
                if (!request.isForMainFrame() || ("https".equals(uri.getScheme()) && vilaweb)) return false;
                if ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (ActivityNotFoundException ignored) {
                        // No hi ha cap navegador instal·lat.
                    }
                }
                return true;
            }
        });

        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(root);
        web.loadUrl(GAME);
    }

    private void inject(String url) {
        if (url != null && url.startsWith(GAME)) web.evaluateJavascript(script, null);
    }

    private String asset(String name) {
        try (InputStream in = getAssets().open(name)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Enrere tanca primer la finestra oberta del joc (Pistes, Solució…). */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.paraulogicatorBack ? window.paraulogicatorBack() : false", closed -> {
            if ("true".equals(closed)) return;
            if (web.canGoBack()) web.goBack(); else finish();
        });
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    /** El joc crida Android.nativeShare() quan existeix. */
    private final class Share {
        @JavascriptInterface
        public void nativeShare(String title, String message, String url) {
            Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_SUBJECT, title)
                    .putExtra(Intent.EXTRA_TEXT, message + " " + url);
            runOnUiThread(() -> startActivity(Intent.createChooser(send, null)));
        }
    }
}
