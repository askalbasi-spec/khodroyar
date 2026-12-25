/**
 * تنظیمات تبلیغ و پرداخت. مقدارها هنگام build از متغیرهای محیطی EXPO_PUBLIC_* خوانده می‌شوند
 * (در فایل .env یا تنظیمات build). هیچ راز سمت سروری اینجا نیست؛ کلید RSA بازار کلید «عمومی» است.
 */
export const MONETIZATION = {
  bazaarRsaKey: process.env.EXPO_PUBLIC_BAZAAR_RSA_KEY ?? "",
  skuMonthly: process.env.EXPO_PUBLIC_PRO_MONTHLY_SKU ?? "pro_monthly",
  skuYearly: process.env.EXPO_PUBLIC_PRO_YEARLY_SKU ?? "pro_yearly",
  // قیمت فقط برای نمایش است و باید با مقدار ثبت‌شده در پنل بازار یکی باشد.
  priceMonthlyLabel: process.env.EXPO_PUBLIC_PRO_MONTHLY_PRICE ?? "۹۹٬۰۰۰ تومان / ماه",
  priceYearlyLabel: process.env.EXPO_PUBLIC_PRO_YEARLY_PRICE ?? "۷۹۰٬۰۰۰ تومان / سال",
  tapsellBannerZone: process.env.EXPO_PUBLIC_TAPSELL_BANNER_ZONE ?? "",
  tapsellInterstitialZone: process.env.EXPO_PUBLIC_TAPSELL_INTERSTITIAL_ZONE ?? "",
  adiveryAppId: process.env.EXPO_PUBLIC_ADIVERY_APP_ID ?? "",
  adiveryBannerPlacement: process.env.EXPO_PUBLIC_ADIVERY_BANNER ?? "",
  adiveryInterstitialPlacement: process.env.EXPO_PUBLIC_ADIVERY_INTERSTITIAL ?? "",
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? "",
  privacyUrl: process.env.EXPO_PUBLIC_PRIVACY_URL ?? "",
} as const;
