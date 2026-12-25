import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { AppButton, AppIcon, Card, IconButton, Notice, PageHeader, ScreenShell, SectionHeading, StatusBadge, usePalette, type KhodroyarIconName } from "@/components/khodroyar/ui";
import { Text } from "@/components/khodroyar/text";
import { FREE_LIMITS } from "@/lib/khodroyar/entitlement";
import { MONETIZATION } from "@/lib/khodroyar/monetization-config";
import { usePro } from "@/lib/khodroyar/pro";

type Item = "noAds" | "themePack" | "lifetime";

const COMPARE: { label: string; free: string; pro: string }[] = [
  { label: "تعداد خودرو", free: `${FREE_LIMITS.vehicles} خودرو`, pro: "نامحدود" },
  { label: "کیف اسناد", free: `تا ${FREE_LIMITS.documents} سند`, pro: "نامحدود" },
  { label: "عکس فاکتور و رویداد", free: `تا ${FREE_LIMITS.photos} عکس`, pro: "نامحدود" },
  { label: "خروجی PDF، اکسل و ورد", free: "فقط پیش‌نمایش", pro: "دارد" },
  { label: "گزارش هزینه هر کیلومتر و نمودارها", free: "ندارد", pro: "دارد" },
  { label: "پیش‌بینی موعد از روی رانندگی", free: "ندارد", pro: "دارد" },
  { label: "تم‌ها و پس‌زمینه‌ها", free: "۲ تم و ۲ پس‌زمینه", pro: "همه + تم‌های فصلی" },
  { label: "تبلیغات", free: "دارد", pro: "ندارد" },
];

const SOON: { icon: KhodroyarIconName; title: string; text: string }[] = [
  { icon: "account-group-outline", title: "اشتراک خانوادگی", text: "یادآور بیمه و معاینه فنی برای همسر یا راننده دوم" },
  { icon: "truck-outline", title: "ناوگان و چند راننده", text: "مدیریت چند خودرو و راننده برای کسب‌وکارهای کوچک" },
];

export default function StoreScreen() {
  const palette = usePalette();
  const router = useRouter();
  const { isPro, adsFree, themesUnlocked, status, billingAvailable, subscribe, restore, buy } = usePro();
  const [message, setMessage] = useState("");
  const busy = status === "purchasing" || status === "checking";

  const run = async (action: () => Promise<{ ok: true } | { ok: false; message: string }>, success: string) => {
    setMessage("");
    const result = await action();
    setMessage(result.ok ? success : result.message);
  };
  const ok = "خرید انجام شد. ممنون از حمایت شما!";

  const product = (item: Item, icon: KhodroyarIconName, title: string, text: string, price: string, owned: boolean) => (
    <Card key={item}>
      <View style={styles.head}>
        <AppIcon name={icon} size={26} color={palette.amber} />
        <View style={styles.flex}>
          <Text style={[styles.title, { color: palette.ink }]}>{title}</Text>
          <Text style={[styles.sub, { color: palette.muted }]}>{text}</Text>
        </View>
        {owned ? <StatusBadge label="فعال" tone="done" /> : null}
      </View>
      {!owned ? <AppButton label={`خرید · ${price}`} tone={item === "lifetime" ? "primary" : "soft"} icon="cart-outline" disabled={busy || !billingAvailable} onPress={() => void run(() => buy(item), ok)} /> : null}
    </Card>
  );

  return (
    <ScreenShell scene="home">
      <PageHeader eyebrow="خودرویار" title="فروشگاه" subtitle={isPro ? "اشتراک یا خرید کلی شما فعال است" : "امکانات بیشتر با یک پرداخت ساده"} trailing={<IconButton icon="arrow-right" label="بازگشت" onPress={() => router.back()} />} />
      {message ? <Notice text={message} tone="info" /> : null}
      {!billingAvailable ? <Notice text="پرداخت فقط در نسخهٔ نصب‌شده از کافه‌بازار و با نصب بودن برنامهٔ بازار فعال است." /> : null}

      <SectionHeading title="اشتراک خودرویار پرو" />
      <Card>
        <View style={styles.head}>
          <AppIcon name={isPro ? "star-circle" : "star-circle-outline"} size={28} color={palette.amber} />
          <View style={styles.flex}>
            <Text style={[styles.title, { color: palette.ink }]}>{isPro ? "پرو فعال است" : "همهٔ امکانات، بدون تبلیغ"}</Text>
            <Text style={[styles.sub, { color: palette.muted }]}>ماهانه یا سالانه؛ لغو از بخش «اشتراک‌ها»ی کافه‌بازار</Text>
          </View>
        </View>
        {!isPro ? (
          <View style={styles.buttons}>
            <AppButton label={`اشتراک سالانه · ${MONETIZATION.priceYearlyLabel}`} icon="star-circle-outline" disabled={busy || !billingAvailable} onPress={() => void run(() => subscribe("yearly"), "اشتراک پرو فعال شد. ممنون از حمایت شما!")} />
            <AppButton label={`اشتراک ماهانه · ${MONETIZATION.priceMonthlyLabel}`} tone="soft" disabled={busy || !billingAvailable} onPress={() => void run(() => subscribe("monthly"), "اشتراک پرو فعال شد. ممنون از حمایت شما!")} />
          </View>
        ) : null}
      </Card>

      <SectionHeading title="خرید یک‌باره" />
      {product("noAds", "advertisements-off", "حذف تبلیغات برای همیشه", "بنر و تبلیغ تمام‌صفحه برای همیشه برداشته می‌شود.", MONETIZATION.priceNoAdsLabel, adsFree)}
      {product("themePack", "palette-swatch-outline", "بستهٔ تم و پس‌زمینه", "همهٔ تم‌های رنگی و فصلی (نوروز، یلدا، زمستان، پاییز، تابستان) و همهٔ پس‌زمینه‌های عکس.", MONETIZATION.priceThemePackLabel, themesUnlocked)}
      {product("lifetime", "crown-outline", "خرید کلی (پرو برای همیشه)", "همهٔ امکانات پرو بدون اشتراک و بدون تبلیغ، با یک پرداخت.", MONETIZATION.priceLifetimeLabel, isPro)}

      <AppButton label="بازیابی خریدهای قبلی" tone="outline" icon="backup-restore" disabled={busy || !billingAvailable} onPress={() => void run(restore, "وضعیت خریدها بررسی شد.")} />

      <SectionHeading title="رایگان یا پرو" />
      <Card>
        <View style={styles.tableRow}>
          <Text style={[styles.cellLabel, { color: palette.muted }]}> </Text>
          <Text style={[styles.cell, styles.bold, { color: palette.muted }]}>رایگان</Text>
          <Text style={[styles.cell, styles.bold, { color: palette.accent }]}>پرو</Text>
        </View>
        {COMPARE.map((row) => (
          <View key={row.label} style={[styles.tableRow, { borderTopColor: palette.line }]}>
            <Text style={[styles.cellLabel, { color: palette.ink }]}>{row.label}</Text>
            <Text style={[styles.cell, { color: palette.muted }]}>{row.free}</Text>
            <Text style={[styles.cell, styles.bold, { color: palette.accent }]}>{row.pro}</Text>
          </View>
        ))}
      </Card>

      <SectionHeading title="به‌زودی" />
      {SOON.map((item) => (
        <Card key={item.title}>
          <View style={styles.head}>
            <AppIcon name={item.icon} size={24} color={palette.muted} />
            <View style={styles.flex}>
              <Text style={[styles.title, { color: palette.ink }]}>{item.title}</Text>
              <Text style={[styles.sub, { color: palette.muted }]}>{item.text}</Text>
            </View>
            <StatusBadge label="به‌زودی" tone="neutral" />
          </View>
        </Card>
      ))}
      <Text style={[styles.legal, { color: palette.muted }]}>
        پرداخت‌ها از طریق کافه‌بازار انجام می‌شود. خریدهای یک‌باره با ورود به همان حساب بازار قابل بازیابی است. با پایان اشتراک، امکانات پرو قفل می‌شود اما داده‌های شما حذف نمی‌شود.
      </Text>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  title: { fontSize: 15, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  sub: { fontSize: 12, lineHeight: 19, marginTop: 2, textAlign: "right", writingDirection: "rtl" },
  buttons: { gap: 10 },
  tableRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "transparent" },
  cellLabel: { flex: 1.3, fontSize: 12, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  cell: { flex: 1, fontSize: 12, textAlign: "center", writingDirection: "rtl" },
  bold: { fontWeight: "700" },
  legal: { fontSize: 11, lineHeight: 18, textAlign: "right", writingDirection: "rtl" },
});
