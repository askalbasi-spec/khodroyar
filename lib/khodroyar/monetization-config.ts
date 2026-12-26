/**
 * تنظیمات تبلیغ و پرداخت. مقدارها هنگام build از متغیرهای محیطی EXPO_PUBLIC_* خوانده می‌شوند
 * (در فایل .env یا تنظیمات build). هیچ راز سمت سروری اینجا نیست؛ کلید RSA بازار کلید «عمومی» است.
 */
export const MONETIZATION = {
  // کلید عمومی RSA بازار برای تأیید امضای خریدها؛ محرمانه نیست و داخل هر APK هست.
  bazaarRsaKey: process.env.EXPO_PUBLIC_BAZAAR_RSA_KEY || "MIHNMA0GCSqGSIb3DQEBAQUAA4G7ADCBtwKBrwDQSOy9yiN/4o8rOqETneyjWz/6DKw+OaebycGWLxE8eR7/kvKezu/pY3Mc8K1yY2Vr7+0hBzkLhmEP3XQoRhRws9X8H5xd0FQBN6wrs1ML7nhnoBg0E5e8fuD7dFzdj5fTCPmHBqpk8NWZLUBSsT2JfLuJmId6LCiutm32fNajU6op6OvBlKIFvyn9IGrFLdVb8zu6OHpSiG6KD3sh3AbYoHMBg2YXMoRxLX6T3CkCAwEAAQ==",
  skuMonthly: process.env.EXPO_PUBLIC_PRO_MONTHLY_SKU ?? "pro_monthly",
  skuYearly: process.env.EXPO_PUBLIC_PRO_YEARLY_SKU ?? "pro_yearly",
  // قیمت فقط برای نمایش است و باید با مقدار ثبت‌شده در پنل بازار یکی باشد.
  priceMonthlyLabel: process.env.EXPO_PUBLIC_PRO_MONTHLY_PRICE ?? "۴۹٬۰۰۰ تومان / ماه",
  priceYearlyLabel: process.env.EXPO_PUBLIC_PRO_YEARLY_PRICE ?? "۳۹۰٬۰۰۰ تومان / سال",
  skuNoAds: process.env.EXPO_PUBLIC_SKU_NO_ADS ?? "remove_ads",
  skuThemePack: process.env.EXPO_PUBLIC_SKU_THEME_PACK ?? "theme_pack",
  skuLifetime: process.env.EXPO_PUBLIC_SKU_LIFETIME ?? "pro_lifetime",
  priceNoAdsLabel: process.env.EXPO_PUBLIC_PRICE_NO_ADS ?? "۷۹٬۰۰۰ تومان",
  priceThemePackLabel: process.env.EXPO_PUBLIC_PRICE_THEME_PACK ?? "۵۹٬۰۰۰ تومان",
  priceLifetimeLabel: process.env.EXPO_PUBLIC_PRICE_LIFETIME ?? "۶۹۰٬۰۰۰ تومان",
  tapsellBannerZone: process.env.EXPO_PUBLIC_TAPSELL_BANNER_ZONE ?? "",
  tapsellInterstitialZone: process.env.EXPO_PUBLIC_TAPSELL_INTERSTITIAL_ZONE ?? "",
  adiveryAppId: process.env.EXPO_PUBLIC_ADIVERY_APP_ID ?? "",
  adiveryBannerPlacement: process.env.EXPO_PUBLIC_ADIVERY_BANNER ?? "",
  adiveryInterstitialPlacement: process.env.EXPO_PUBLIC_ADIVERY_INTERSTITIAL ?? "",
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? "",
  privacyUrl: process.env.EXPO_PUBLIC_PRIVACY_URL ?? "",
} as const;
