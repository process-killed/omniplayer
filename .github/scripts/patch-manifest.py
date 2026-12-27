"""Add the permissions OmniPlay needs to the generated Android manifest.

Capacitor writes a minimal manifest; media playback needs read access to video and
audio, and on Android 13+ that is READ_MEDIA_* rather than READ_EXTERNAL_STORAGE.
Idempotent: running it twice changes nothing.
"""
import sys
from pathlib import Path

PERMISSIONS = """    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
"""

# Capacitor already writes android:configChanges on its activity. Adding a second
# copy is a hard XML error ("Attribute configChanges ... was already specified"),
# which is exactly how the build broke. So merge into the existing value instead.
REQUIRED_CONFIG = [
    "orientation",
    "screenSize",
    "smallestScreenSize",
    "screenLayout",
    "keyboardHidden",
    "uiMode",
    "density",
]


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
    if 'android.permission.INTERNET' not in xml:
        xml = xml.replace("<application", '    <uses-permission android:name="android.permission.INTERNET" />\n    <application', 1)
    xml = add_intent_filters(xml)
    xml = add_activity_attrs(xml)
    path.write_text(xml)
    print("manifest patched")
    return 0


def add_activity_attrs(xml: str) -> str:
    """Picture-in-picture, and stop rotation from recreating the activity.

    Without configChanges the activity is recreated on rotation and the WebView's
    video dies mid-playback. Without supportsPictureInPicture the
    enterPictureInPictureMode() call throws.
    """
    import re

    match = re.search(r"<activity\b[^>]*>", xml)
    if not match:
        print("no <activity> tag — skipping activity attributes")
        return xml

    tag = match.group(0)
    original = tag

    # 1) merge configChanges rather than adding a second attribute
    config_match = re.search(r'android:configChanges="([^"]*)"', tag)
    if config_match:
        flags = [flag.strip() for flag in config_match.group(1).split("|") if flag.strip()]
        for flag in REQUIRED_CONFIG:
            if flag not in flags:
                flags.append(flag)
        tag = tag[: config_match.start()] + f'android:configChanges="{"|".join(flags)}"' + tag[config_match.end():]
    else:
        tag = tag[:-1] + f' android:configChanges="{"|".join(REQUIRED_CONFIG)}">'

    # 2) the two attributes Capacitor does not set
    for attr in ('android:supportsPictureInPicture="true"', 'android:resizeableActivity="true"'):
        if attr.split("=")[0] not in tag:
            tag = tag[:-1] + " " + attr + ">"

    if tag == original:
        return xml
    return xml[: match.start()] + tag + xml[match.end():]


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
