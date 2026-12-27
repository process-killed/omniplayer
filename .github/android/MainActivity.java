package app.omniplay.player;

import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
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
