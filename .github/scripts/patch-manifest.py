"""Add the permissions OmniPlay needs to the generated Android manifest.

Capacitor writes a minimal manifest; media playback needs read access to video and
audio, and on Android 13+ that is READ_MEDIA_* rather than READ_EXTERNAL_STORAGE.
Idempotent: running it twice changes nothing.
"""
import sys
from pathlib import Path

PERMISSIONS = """    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
"""

ACTIVITY_ATTRS = (
    'android:supportsPictureInPicture="true" '
    'android:resizeableActivity="true" '
    'android:configChanges="orientation|screenSize|smallestScreenSize|screenLayout|keyboardHidden|uiMode|density" '
)


def main() -> int:
    path = Path(sys.argv[1])
    xml = path.read_text()
    if "READ_MEDIA_VIDEO" in xml:
        print("manifest already patched")
        return 0
    if "<application" not in xml:
        print("no <application> tag — nothing to patch")
        return 1
    xml = xml.replace("<application", PERMISSIONS + "    <application", 1)
    xml = add_intent_filters(xml)
    xml = add_activity_attrs(xml)
    path.write_text(xml)
    print("manifest patched")
    return 0


def add_activity_attrs(xml: str) -> str:
    """Picture-in-picture, and stop rotation from recreating the activity.

    Without configChanges, rotating the phone recreates MainActivity and the
    WebView's video dies mid-playback. Without supportsPictureInPicture the
    enterPictureInPictureMode() call throws.
    """
    if 'supportsPictureInPicture' in xml:
        return xml
    return xml.replace("<activity", "<activity " + ACTIVITY_ATTRS, 1)


VIEW_FILTERS = """
            <!-- "Open with OmniPlay" for media files, the same list the web
                 manifest declares for the PWA. -->
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:mimeType="video/*" />
                <data android:mimeType="audio/*" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="video/*" />
                <data android:mimeType="audio/*" />
            </intent-filter>
"""


def add_intent_filters(xml: str) -> str:
    """Teach the launcher activity to receive media files."""
    if 'android:mimeType="video/*"' in xml:
        return xml
    marker = "</activity>"
    index = xml.find(marker)
    if index == -1:
        return xml
    return xml[:index] + VIEW_FILTERS + xml[index:]

if __name__ == "__main__":
    raise SystemExit(main())
