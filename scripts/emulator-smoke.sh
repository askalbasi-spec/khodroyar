#!/usr/bin/env bash
# اجرا روی شبیه‌ساز: نصب، باز کردن اپ و چاپ لاگ بسته‌شدن
APK=android/app/build/outputs/apk/release/app-release.apk
PKG=$(aapt dump badging "$APK" 2>/dev/null | sed -n "s/package: name='\([^']*\)'.*/\1/p")
if [ -z "$PKG" ]; then PKG="${ANDROID_PACKAGE:-ir.khodroyar.app}"; fi
echo "PACKAGE=$PKG"
adb install -r "$APK" || exit 1
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1
sleep 25
echo "=== PROCESS ALIVE? ==="
adb shell pidof "$PKG" || echo "NOT RUNNING (crashed)"
echo "=== CRASH LOG ==="
adb logcat -d -v time | grep -E "AndroidRuntime|FATAL|ReactNativeJS|Fatal signal|backtrace|System.err|UnsatisfiedLink|ClassNotFound|NoClassDefFound|Exception" | head -150
echo "=== END ==="
exit 0
