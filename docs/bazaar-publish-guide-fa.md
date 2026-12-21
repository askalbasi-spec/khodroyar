# راهنمای انتشار «خودرویار» در کافه‌بازار

مراحل ۱ تا ۴ در گیت‌هاب‌اند و ۵ تا ۸ در پنل بازار و تپسل. به ترتیب انجام بده.

## ۱. فعال کردن صفحهٔ سیاست حریم خصوصی
گیت‌هاب: مخزن ← Settings ← Pages ← Source: «Deploy from a branch» ← شاخهٔ `main` و پوشهٔ `/docs` ← Save.
بعد از چند دقیقه صفحه اینجا باز می‌شود (نام کاربری و مخزن را جایگزین کن):
`https://USERNAME.github.io/khodroyar/privacy-policy-fa.html`
پیش از انتشار، ایمیل داخل `docs/privacy-policy-fa.html` را با ایمیل واقعی عوض کن.

## ۲. ساخت کلید امضا (فقط یک بار)
روی کامپیوتر با JDK این را بزن و به پرسش‌ها جواب بده:
```
keytool -genkeypair -v -keystore khodroyar-release.jks -alias khodroyar -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 khodroyar-release.jks > keystore_base64.txt      # در مک: base64 -i khodroyar-release.jks
```
فایل `khodroyar-release.jks` را در چند جای امن نگه دار و **هرگز در گیت‌هاب نگذارش**. اگر گم شود دیگر نمی‌توانی برنامه را به‌روز کنی.

## ۳. رازها و متغیرها در گیت‌هاب
Settings ← Secrets and variables ← Actions.

**Secrets:**
| نام | مقدار |
|---|---|
| `KEYSTORE_BASE64` | محتوای `keystore_base64.txt` |
| `KEYSTORE_PASSWORD` | رمز فایل کلید |
| `KEY_PASSWORD` | رمز کلید |
| `KEY_ALIAS` | `khodroyar` |
| `BAZAAR_RSA_KEY` | کلید عمومی RSA از پنل بازار (مرحلهٔ ۶) |
| `TAPSELL_APP_KEY` | کلید اپ تپسل (مرحلهٔ ۷) |
| `TAPSELL_BANNER_ZONE` | شناسهٔ زون بنر |
| `TAPSELL_INTERSTITIAL_ZONE` | شناسهٔ زون تمام‌صفحه |

**Variables:**
| نام | مقدار |
|---|---|
| `ANDROID_PACKAGE` | شناسهٔ بسته، مثلاً `ir.yourname.khodroyar` (بعد از انتشار تغییرناپذیر) |
| `PRIVACY_URL` | آدرس صفحهٔ مرحلهٔ ۱ |
| `SUPPORT_EMAIL` | ایمیل پشتیبانی |
| `PRO_MONTHLY_PRICE` / `PRO_YEARLY_PRICE` | متن قیمت نمایشی؛ باید با پنل بازار یکی باشد |

## ۴. ساخت APK
با هر تغییر در `main` (یا Actions ← Android APK ← Run workflow) فایل `khodroyar-bazaar.apk` ساخته می‌شود:
`https://github.com/USERNAME/khodroyar/releases/tag/khodroyar-store-build`
اگر ساخت خطا داد، همان صفحهٔ Actions را باز کن و متن خطا را برای من بفرست.

## ۵. ثبت برنامه در پنل بازار
pishkhan.cafebazaar.ir ← برنامهٔ جدید با **همان شناسهٔ بسته**. APK را بارگذاری کن، متن معرفی را از `docs/store-listing-fa.md` بردار و آیکن و حداقل ۳ اسکرین‌شات بگذار.

## ۶. اشتراک‌ها و کلید RSA
بخش پرداخت درون‌برنامه‌ای ← دو محصول از نوع **اشتراک** با همین شناسه‌ها (دقیقاً با همین املا):
- `pro_monthly` (ماهانه)
- `pro_yearly` (سالانه)

کلید عمومی RSA را از همین صفحه کپی کن و در Secret با نام `BAZAAR_RSA_KEY` بگذار. بعد ساخت را دوباره اجرا کن و APK تازه را در پنل بارگذاری کن.

## ۷. تپسل
در پنل تپسل (tapsell.ir) اپ بساز و یک زون بنر و یک زون تمام‌صفحه تعریف کن. مقدارها را در Secrets بگذار (مرحلهٔ ۳). تبلیغ بعد از تأیید اپ در تپسل شروع به نمایش می‌کند.

## ۸. آزمایش پیش از ارسال
APK را روی گوشی که بازار نصب و وارد حساب است نصب کن و امتحان کن:
- بنر تبلیغ پایین صفحه (بدون اشتراک)
- خرید اشتراک، سپس حذف تبلیغ‌ها؛ «بازیابی خرید»
- پشتیبان‌گیری و بازیابی، خروجی CSV/PDF، افزودن سند
- حالت تیره و چینش راست‌به‌چپ

بعد برنامه را برای بررسی بفرست.

## نکته‌ها
- برای هر نسخهٔ تازه شمارهٔ `versionCode` خودکار از شمارهٔ اجرای Actions می‌آید؛ `version` را در `app.config.ts` به‌روز کن.
- در توضیح برنامه بنویس نسخهٔ رایگان تبلیغ دارد و اشتراک پرو اختیاری است.
- بدون `KEYSTORE_BASE64` فقط APK آزمایشی (امضای debug) ساخته می‌شود که برای بازار قابل‌قبول نیست.
