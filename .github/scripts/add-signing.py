"""Append a release signing config to the generated app/build.gradle."""
import sys
from pathlib import Path

BLOCK = """
android {
    signingConfigs {
        release {
            storeFile file('release.keystore')
            storePassword System.getenv('STORE_PASSWORD')
            keyAlias System.getenv('KEY_ALIAS')
            keyPassword System.getenv('KEY_PASSWORD')
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
        }
    }
}
"""

def main() -> int:
    path = Path(sys.argv[1])
    text = path.read_text()
    if "signingConfigs" in text:
        print("signing already configured")
        return 0
    path.write_text(text + BLOCK)
    print("signing added")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
