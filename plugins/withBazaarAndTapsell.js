/**
 * Config plugin: تنظیمات بومی لازم برای کافه‌بازار و تپسل هنگام prebuild.
 *  - مخزن JitPack (Poolakey) و مخزن تپسل
 *  - کلید اپ تپسل به‌صورت manifestPlaceholders
 *  - خاموش‌کردن RTL خودکار سیستم (چینش اپ به‌صورت دستی RTL است)
 *  - allowBackup=false تا داده‌های خودرو از طریق پشتیبان‌گیری گوگل/ADB بیرون نرود
 */
const { withProjectBuildGradle, withAppBuildGradle, withAndroidManifest } = require("@expo/config-plugins");

const MARK = "// khodroyar-managed";

function withRepos(config) {
  return withProjectBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes(MARK + " repos")) {
      // مخزن‌ها «بعد از» google و mavenCentral و فقط برای گروه‌های خودشان اضافه می‌شوند.
      // اگر در ابتدای فهرست بیایند، Gradle هر کتابخانه را اول از آن‌ها می‌خواهد و با خطای 401/403 ساخت می‌شکند.
      const repos = `
    ${MARK} repos
    maven {
      url 'https://maven.tapsell.ir'
      content { includeGroupByRegex 'ir[.]tapsell.*' }
    }
    maven {
      url 'https://jitpack.io'
      content { includeGroupByRegex 'com[.]github[.].*' }
    }`;
      src = src.replace(/(allprojects\s*\{\s*repositories\s*\{[\s\S]*?mavenCentral\(\))/, (m) => m + repos);
    }
    cfg.modResults.contents = src;
    return cfg;
  });
}

function withTapsellKey(config, { tapsellAppKey }) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    src = src.replace(new RegExp(`\\s*${MARK} tapsell[\\s\\S]*?${MARK} tapsell-end\\n?`), "\n");
    // مانیفست تپسل همیشه یک مقدار می‌خواهد. بدون کلید واقعی، یک مقدار موقتی می‌گذاریم تا ساخت بشکند؛
    // تبلیغ هم بدون زون‌های واقعی هیچ درخواستی نمی‌فرستد (ads.ts). برای انتشار حتماً TAPSELL_APP_KEY را بگذارید.
    const key = tapsellAppKey || "UNSET-TAPSELL-KEY";
    const block = `
        ${MARK} tapsell
        manifestPlaceholders = [TapsellMediationAppKey: "${key}"]
        ${MARK} tapsell-end
`;
    src = src.replace(/defaultConfig\s*\{/, (m) => m + block);
    cfg.modResults.contents = src;
    return cfg;
  });
}

function withManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) {
      // راه‌اندازی خودکار تپسل خاموش است؛ فقط وقتی کلید و زون واقعی باشد، از جاوااسکریپت (ads.ts) راه‌اندازی می‌شود.
      // بدون این، SDK موقع باز شدن اپ با کلید خالی/موقتی شروع می‌شود و ممکن است اپ را بشکند.
      const meta = (app["meta-data"] = app["meta-data"] ?? []);
      const name = "ir.tapsell.mediation.AUTO_INIT";
      const existing = meta.find((m) => m.$["android:name"] === name);
      if (existing) existing.$["android:value"] = "false";
      else meta.push({ $: { "android:name": name, "android:value": "false" } });
      app.$["android:supportsRtl"] = "false";
      app.$["android:allowBackup"] = "false";
    }
    return cfg;
  });
}

module.exports = function withBazaarAndTapsell(config, props = {}) {
  config = withRepos(config);
  config = withTapsellKey(config, props);
  config = withManifest(config);
  return config;
};
