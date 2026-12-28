package app.omniplay.player;

import android.app.PictureInPictureParams;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;

/**
 * Android shell for OmniPlay.
 *
 * Three things the plain Capacitor activity does not do:
 *   1. let media start without a tap (autoplay was blocked in the WebView),
 *   2. shrink into picture-in-picture when the viewer leaves the app,
 *   3. keep the WebView alive when the activity is paused, so audio continues.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WebSettings settings = getBridge().getWebView().getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(true);
        settings.setSupportZoom(false);
        getBridge().getWebView().setBackgroundColor(0xFF000000);

        if (supportsPip()) {
            enterPipParams();
        }

        // JavaScript cannot hide the system bars or rotate the screen from a
        // WebView, so the page asks this bridge to do it.
        getBridge().getWebView().addJavascriptInterface(new NativeBridge(), "OmniNative");
    }

    /** Exposed to the page as window.OmniNative. */
    private class NativeBridge {
        @JavascriptInterface
        public void setImmersive(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyImmersive(on);
                }
            });
        }

        @JavascriptInterface
        public void lockLandscape(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    setRequestedOrientation(on
                        ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                        : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                }
            });
        }
    }

    /** Hide the status and navigation bars — the real fullscreen in Android. */
    private void applyImmersive(boolean on) {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = window.getInsetsController();
            if (controller == null) return;
            if (on) {
                window.setDecorFitsSystemWindows(false);
                controller.hide(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            } else {
                window.setDecorFitsSystemWindows(true);
                controller.show(WindowInsets.Type.systemBars());
            }
            return;
        }
        View decor = window.getDecorView();
        if (on) {
            decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        } else {
            decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    private boolean supportsPip() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }

    private void enterPipParams() {
        try {
            setPictureInPictureParams(
                new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9)).build()
            );
        } catch (Exception ignored) {
            // PiP is a nicety; never let it crash startup.
        }
    }

    /** Home button or app switch: go small instead of stopping playback. */
    @Override
    public void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (!supportsPip() || isInPictureInPictureMode()) return;
        try {
            enterPictureInPictureMode(
                new PictureInPictureParams.Builder().setAspectRatio(new Rational(16, 9)).build()
            );
        } catch (Exception ignored) {
            // Some launchers refuse while a permission dialog is open.
        }
    }

    /** Do not pause the WebView: audio keeps playing with the screen off. */
    @Override
    public void onPause() {
        super.onPause();
    }
}
