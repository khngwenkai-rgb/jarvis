package sh.freecode.jarvis;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity implements RecognitionListener {

    private static final int REQUEST_MIC = 4101;

    private WebView webView;
    private TextView offlineNotice;
    private SpeechRecognizer recognizer;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private boolean listening = false;
    private String pendingSpeech = null;
    private boolean pageLoaded = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#040B18"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#040B18"));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUserAgentString(settings.getUserAgentString() + " JarvisAndroid/1.0");

        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new Bridge(), "JarvisAndroid");

        offlineNotice = new TextView(this);
        offlineNotice.setText("JARVIS can’t reach its site. Check your connection — changes you already made are saved on this device.");
        offlineNotice.setTextColor(Color.parseColor("#E9EFFA"));
        offlineNotice.setTextSize(14f);
        offlineNotice.setBackgroundColor(Color.parseColor("#0A1D35"));
        offlineNotice.setPadding(dp(20), dp(14), dp(20), dp(14));
        offlineNotice.setVisibility(View.GONE);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                offlineNotice.setVisibility(View.GONE);
                applyWindowInsets(root);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && !pageLoaded) {
                    offlineNotice.setVisibility(View.VISIBLE);
                }
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        FrameLayout.LayoutParams noticeParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        root.addView(offlineNotice, noticeParams);

        setContentView(root);
        applyWindowInsets(root);

        setupSpeech();
        webView.loadUrl(getString(R.string.app_url));
    }

    private void applyWindowInsets(FrameLayout root) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
            view.setPadding(0, bars.top, 0, 0);
            return insets;
        });
        root.requestApplyInsets();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void setupSpeech() {
        if (SpeechRecognizer.isRecognitionAvailable(this)) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(this);
        }

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                tts.setLanguage(Locale.UK);
                tts.setSpeechRate(1.02f);
                tts.setPitch(0.94f);
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) { }

                    @Override
                    public void onDone(String utteranceId) {
                        runOnUiThread(MainActivity.this::notifySpeechEnded);
                    }

                    @Override
                    public void onError(String utteranceId) {
                        runOnUiThread(MainActivity.this::notifySpeechEnded);
                    }
                });
                ttsReady = true;
                if (pendingSpeech != null) {
                    speakNow(pendingSpeech);
                    pendingSpeech = null;
                }
            }
        });
    }

    private void notifySpeechEnded() {
        eval("window.jarvisSpeech && window.jarvisSpeech.onEnd && window.jarvisSpeech.onEnd()");
    }

    private void eval(String script) {
        if (webView == null) return;
        webView.evaluateJavascript(script, null);
    }

    private void emitVoice(String method, String value) {
        String arg = value == null ? "" : JSONObject.quote(value);
        eval("window.jarvisVoice && window.jarvisVoice." + method + " && window.jarvisVoice." + method + "(" + arg + ")");
    }

    private void speakNow(String text) {
        if (!ttsReady || tts == null) {
            pendingSpeech = text;
            return;
        }
        Bundle params = new Bundle();
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, "jarvis-" + System.currentTimeMillis());
    }

    private void startListening() {
        if (recognizer == null) {
            emitVoice("onError", "Speech recognition isn’t available on this phone. Install or enable Google speech services, or type instead.");
            return;
        }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQUEST_MIC);
            return;
        }
        if (listening) return;
        if (ttsReady && tts != null) tts.stop();
        notifySpeechEnded();

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-GB");
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "en-GB");
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());

        listening = true;
        emitVoice("onStart", null);
        try {
            recognizer.startListening(intent);
        } catch (Exception err) {
            listening = false;
            emitVoice("onError", "Voice input couldn’t start. Give it a moment, or type instead.");
            emitVoice("onEnd", null);
        }
    }

    private void stopListening() {
        if (recognizer != null && listening) {
            recognizer.stopListening();
            recognizer.cancel();
        }
        listening = false;
        emitVoice("onEnd", null);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_MIC) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                startListening();
            } else {
                emitVoice("onError", "Microphone access is blocked. Allow it in Android settings, or type instead.");
                emitVoice("onEnd", null);
            }
        }
    }

    /* RecognitionListener */
    @Override public void onReadyForSpeech(Bundle params) { }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float rmsdB) { }
    @Override public void onBufferReceived(byte[] buffer) { }
    @Override public void onEndOfSpeech() { }

    @Override
    public void onError(int error) {
        listening = false;
        String message;
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                message = "I didn’t catch that. Try again, or type it.";
                break;
            case SpeechRecognizer.ERROR_AUDIO:
                message = "The microphone didn’t pick anything up. Check it isn’t in use.";
                break;
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                message = "Microphone access is blocked. Allow it in Android settings, or type instead.";
                break;
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                message = "Speech recognition needs a connection right now. Typing always works.";
                break;
            default:
                message = "Voice input hit a snag. Typing always works.";
        }
        emitVoice("onError", message);
        emitVoice("onEnd", null);
    }

    @Override
    public void onResults(Bundle results) {
        listening = false;
        String text = firstResult(results);
        emitVoice("onFinal", text == null ? "" : text);
        emitVoice("onEnd", null);
    }

    @Override
    public void onPartialResults(Bundle partialResults) {
        String text = firstResult(partialResults);
        if (text != null) emitVoice("onPartial", text);
    }

    @Override public void onEvent(int eventType, Bundle params) { }

    private String firstResult(Bundle bundle) {
        if (bundle == null) return null;
        ArrayList<String> matches = bundle.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (matches == null || matches.isEmpty()) return null;
        return matches.get(0);
    }

    public class Bridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public void startListening() {
            runOnUiThread(MainActivity.this::startListening);
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(MainActivity.this::stopListening);
        }

        @JavascriptInterface
        public void speak(final String text) {
            if (text == null) return;
            runOnUiThread(() -> {
                if (!ttsReady) {
                    pendingSpeech = text;
                } else {
                    speakNow(text);
                }
            });
        }

        @JavascriptInterface
        public void stopSpeaking() {
            runOnUiThread(() -> {
                pendingSpeech = null;
                if (ttsReady && tts != null) tts.stop();
                notifySpeechEnded();
            });
        }

        @JavascriptInterface
        public boolean isOnline() {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            Network network = cm.getActiveNetwork();
            if (network == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        if (webView != null) {
            webView.removeJavascriptInterface("JarvisAndroid");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
