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
      const repos = `
    ${MARK} repos
    maven { url 'https://jitpack.io' }
    maven { url 'https://maven.tapsell.ir' }`;
      src = src.replace(/allprojects\s*\{\s*repositories\s*\{/, (m) => m + repos);
    }
    cfg.modResults.contents = src;
    return cfg;
  });
}

function withTapsellKey(config, { tapsellAppKey }) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    src = src.replace(new RegExp(`\\s*${MARK} tapsell[\\s\\S]*?${MARK} tapsell-end\\n?`), "\n");
    if (tapsellAppKey) {
      const block = `
        ${MARK} tapsell
        manifestPlaceholders = [TapsellMediationAppKey: "${tapsellAppKey}"]
        ${MARK} tapsell-end
`;
      src = src.replace(/defaultConfig\s*\{/, (m) => m + block);
    }
    cfg.modResults.contents = src;
    return cfg;
  });
}

function withManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) {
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
