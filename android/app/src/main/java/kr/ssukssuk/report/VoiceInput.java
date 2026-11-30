package kr.ssukssuk.report;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;
import java.util.ArrayList;
import java.util.Locale;
import java.util.Set;
import java.util.function.Consumer;
import org.json.JSONObject;

/** One foreground, on-device utterance. No audio files, server fallback or service. */
final class VoiceInput implements RecognitionListener {
    static final int PERMISSION_REQUEST = 103;
    private final Activity activity;
    private final Consumer<String> deliver;
    private final boolean supported;
    private SpeechRecognizer recognizer;
    private final android.os.Handler timer = new android.os.Handler(android.os.Looper.getMainLooper());
    private Runnable timeout;
    private TextToSpeech tts;
    private volatile boolean speechReady;
    private boolean foreground;
    private String requestId;

    VoiceInput(Activity activity, Consumer<String> deliver) {
        this.activity = activity;
        this.deliver = deliver;
        supported = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(activity);
        tts = new TextToSpeech(activity, status -> activity.runOnUiThread(() -> {
            if (status != TextToSpeech.SUCCESS || tts == null) return;
            Set<Voice> voices = tts.getVoices();
            if (voices == null) return;
            for (Voice voice : voices) {
                if (Locale.KOREAN.getLanguage().equals(voice.getLocale().getLanguage()) && !voice.isNetworkConnectionRequired() && !voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) {
                    speechReady = tts.setVoice(voice) == TextToSpeech.SUCCESS;
                    break;
                }
            }
        }));
    }

    @JavascriptInterface public boolean isSupported() { return supported; }
    @JavascriptInterface public boolean canSpeak() { return speechReady; }
    @JavascriptInterface public void start(String id) {
        if (id == null || !id.matches("[a-zA-Z0-9-]{1,80}")) return;
        activity.runOnUiThread(() -> {
            cancelInternal();
            if (tts != null) tts.stop();
            requestId = id;
            if (!foreground || activity.isFinishing()) { finish("화면을 연 상태에서 마이크를 눌러주세요.", null); return; }
            if (!supported) { finish("이 기기에서 기기 내 음성인식을 사용할 수 없어요. Android 12 이상과 한국어 음성인식 지원을 확인해주세요.", null); return; }
            if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, PERMISSION_REQUEST);
                return;
            }
            listen();
        });
    }

    void permissionResult(boolean granted) {
        if (requestId == null) return;
        if (granted && foreground) listen();
        else finish("음성 기록을 사용하려면 마이크 권한을 허용해주세요.", null);
    }
    void setForeground(boolean value) {
        foreground = value;
        if (!value && requestId != null) finish("앱이 화면에서 벗어나 음성인식을 중지했어요.", null);
        if (!value && tts != null) tts.stop();
    }
    private void listen() {
        if (requestId == null || !foreground || Build.VERSION.SDK_INT < 31) return;
        try {
            recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);
            final String listeningId = requestId;
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onResults(Bundle results) { if (listeningId.equals(requestId)) VoiceInput.this.onResults(results); }
                @Override public void onError(int error) { if (listeningId.equals(requestId)) VoiceInput.this.onError(error); }
                @Override public void onReadyForSpeech(Bundle params) { }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float rms) { }
                @Override public void onBufferReceived(byte[] buffer) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onPartialResults(Bundle results) { }
                @Override public void onEvent(int eventType, Bundle params) { }
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ko-KR");
            intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
            recognizer.startListening(intent);
            if (listeningId.equals(requestId)) {
                timeout = () -> { if (listeningId.equals(requestId)) finish("음성 입력 시간이 지났어요. 마이크를 눌러 다시 말해주세요.", null); };
                timer.postDelayed(timeout, 20000);
            }
        } catch (RuntimeException ignored) { finish("기기 내 한국어 음성인식을 시작하지 못했어요. 휴대폰의 음성인식 언어 설정을 확인해주세요.", null); }
    }
    @JavascriptInterface public void cancel() { activity.runOnUiThread(this::cancelInternal); }
    private void cancelInternal() {
        requestId = null;
        if (timeout != null) { timer.removeCallbacks(timeout); timeout = null; }
        if (recognizer != null) {
            SpeechRecognizer previous = recognizer;
            recognizer = null;
            previous.cancel(); previous.destroy();
        }
    }
    private void finish(String error, String text) {
        String id = requestId;
        if (id == null) return;
        cancelInternal();
        try {
            JSONObject payload = new JSONObject();
            payload.put("id", id); payload.put("error", error == null ? JSONObject.NULL : error);
            payload.put("text", text == null ? JSONObject.NULL : text);
            deliver.accept(payload.toString());
        } catch (org.json.JSONException ignored) { }
    }
    @JavascriptInterface public void speak(String message) {
        if (message == null || message.length() > 160) return;
        activity.runOnUiThread(() -> { if (foreground && speechReady && tts != null) tts.speak(message, TextToSpeech.QUEUE_FLUSH, null, "record-saved"); });
    }
    void release() { cancelInternal(); if (tts != null) { tts.stop(); tts.shutdown(); tts = null; } speechReady = false; }

    @Override public void onResults(Bundle result) {
        ArrayList<String> texts = result.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        float[] confidence = result.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES);
        if (confidence != null && confidence.length > 0 && confidence[0] >= 0 && confidence[0] < 0.6f) { finish("잘 듣지 못했어요. 마이크를 눌러 한 번 더 말해주세요.", null); return; }
        if (texts == null || texts.isEmpty() || texts.get(0).length() > 300) { finish("인식된 말이 없어요. 한 가지 기록을 짧게 말해주세요.", null); return; }
        finish(null, texts.get(0));
    }
    @Override public void onError(int error) {
        String message = error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED || error == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE
            ? "기기 내 한국어 음성인식이 준비되지 않았어요. 휴대폰의 오프라인 음성 언어 설정을 확인해주세요."
            : error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "마이크 권한을 확인해주세요."
            : "음성을 인식하지 못했어요. 마이크를 눌러 한 가지 기록을 다시 말해주세요.";
        finish(message, null);
    }
    @Override public void onReadyForSpeech(Bundle params) { }
    @Override public void onBeginningOfSpeech() { }
    @Override public void onRmsChanged(float rms) { }
    @Override public void onBufferReceived(byte[] buffer) { }
    @Override public void onEndOfSpeech() { }
    @Override public void onPartialResults(Bundle results) { }
    @Override public void onEvent(int eventType, Bundle params) { }
}
