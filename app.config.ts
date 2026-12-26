// Load environment variables with proper priority (system > .env)
import "./scripts/load-env.js";
import type { ExpoConfig } from "expo/config";

// شناسهٔ بستهٔ اندروید (Application ID). این مقدار بعد از اولین انتشار در کافه‌بازار قابل تغییر نیست؛
// قبل از انتشار آن را با دامنهٔ خودتان یکی کنید (مثلاً ir.yourname.khodroyar) یا با ANDROID_PACKAGE جایگزین کنید.
// هر بخش باید با حرف شروع شود و فقط شامل حروف کوچک انگلیسی، عدد و نقطه باشد.
const bundleId = (process.env.ANDROID_PACKAGE ?? "ir.khodroyar.app")
  .toLowerCase()
  .replace(/[^a-z0-9.]/g, "")
  .replace(/\.+/g, ".")
  .replace(/^\.+|\.+$/g, "")
  .split(".")
  .map((segment) => (/^[a-z]/.test(segment) ? segment : `x${segment}`))
  .join(".");
const schemeFromBundleId = "khodroyar";

const env = {
  // App branding - update these values directly (do not use env vars)
  appName: "خودرویار | سرویس و هزینهٔ خودرو",
  appSlug: "khodroyar",
  // Project branding asset; bundled copies are used by native launchers and splash screens.
  logoUrl: "./assets/images/icon.png",
  scheme: schemeFromBundleId,
  iosBundleId: bundleId,
  androidPackage: bundleId,
};

// Expo serializes this browser-safe subset into native and web bundles. The server-only
// MANUS_API_KEY and MANUS_JWT_SECRET must never enter this object.
const publicRuntime = {
  oauthPortalUrl:
    process.env.MANUS_OAUTH_PORTAL_URL ??
    process.env.VITE_OAUTH_PORTAL_URL ??
    process.env.EXPO_PUBLIC_OAUTH_PORTAL_URL ??
    "",
  oauthServerUrl:
    process.env.MANUS_OAUTH_API_URL ??
    process.env.OAUTH_SERVER_URL ??
    process.env.EXPO_PUBLIC_OAUTH_SERVER_URL ??
    "",
  appId:
    process.env.MANUS_PROJECT_ID ??
    process.env.VITE_APP_ID ??
    process.env.EXPO_PUBLIC_APP_ID ??
    "",
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? "",
};

const config: ExpoConfig = {
  name: env.appName,
  slug: env.appSlug,
  version: "1.0.0",
  extra: publicRuntime,
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: env.scheme,
  userInterfaceStyle: "automatic",
  ios: {
    supportsTablet: true,
    bundleIdentifier: env.iosBundleId,
    "infoPlist": {
        "ITSAppUsesNonExemptEncryption": false
      }
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#123B3A",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
    package: env.androidPackage,
    versionCode: Number(process.env.ANDROID_VERSION_CODE ?? 1),
    permissions: ["POST_NOTIFICATIONS", "SCHEDULE_EXACT_ALARM", "VIBRATE", "RECEIVE_BOOT_COMPLETED"],
  },
  web: {
    bundler: "metro",
    output: "static",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "expo-asset",
    "expo-image",
    "expo-router",
    "expo-secure-store",
    "expo-status-bar",
    "expo-notifications",
    "expo-sharing",
    "expo-document-picker",
    ["expo-image-picker", { cameraPermission: "برای عکس‌گرفتن از فاکتور و رویداد به دوربین نیاز است.", photosPermission: false, microphonePermission: false }],
    // مخزن‌های Maven، کلید تپسل، خاموش‌کردن RTL خودکار سیستم و allowBackup=false
    ["./plugins/withBazaarAndTapsell", { tapsellAppKey: process.env.TAPSELL_APP_KEY ?? "" }],
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#F5F4EE",
        dark: {
          backgroundColor: "#0F1716",
        },
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          // فقط ARM: حجم APK کمتر؛ دستگاه‌های واقعی بازار همه ARM هستند (امولاتور x86 پوشش داده نمی‌شود).
          buildArchs: ["armeabi-v7a", "arm64-v8a"],
          minSdkVersion: 24,
          // R8 کلاس‌های Room/WorkManager را حذف می‌کرد و برنامه هنگام اجرا می‌بست.
          enableMinifyInReleaseBuilds: false,
          enableShrinkResourcesInReleaseBuilds: false,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

export default config;
