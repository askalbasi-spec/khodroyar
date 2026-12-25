import { useRouter, type Href } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { AppButton, AppIcon, Notice, Sheet, usePalette } from "./ui";
import { Text } from "./text";
import { MONETIZATION } from "@/lib/khodroyar/monetization-config";
import { usePro } from "@/lib/khodroyar/pro";

const BENEFITS = [
  "حذف کامل تبلیغات",
  "تم‌های رنگی با پس‌زمینهٔ خودرو",
  "پشتیبان رمزنگاری‌شده و بازیابی",
  "خروجی CSV و گزارش PDF",
  "کیف اسناد خودرو با یادآور انقضا",
];

export function PaywallSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const palette = usePalette();
  const { subscribe, restore, status, billingAvailable, isPro } = usePro();
  const [message, setMessage] = useState("");
  const busy = status === "purchasing" || status === "checking";

  const run = async (action: () => Promise<{ ok: true } | { ok: false; message: string }>, success: string) => {
    setMessage("");
    const result = await action();
    if (result.ok) { setMessage(success); } else { setMessage(result.message); }
  };

  return (
    <Sheet visible={visible} title="خودرویار پرو" subtitle="اشتراک ماهانه یا سالانه، قابل لغو از خود کافه‌بازار" onClose={onClose}>
      {BENEFITS.map((item) => (
        <View key={item} style={styles.row}>
          <AppIcon name="check-circle-outline" size={18} color={palette.accent} />
          <Text style={[styles.benefit, { color: palette.ink }]}>{item}</Text>
        </View>
      ))}
      {message ? <Notice text={message} tone={isPro ? "success" : "info"} /> : null}
      {isPro ? (
        <Notice text="اشتراک پرو شما فعال است." tone="success" />
      ) : billingAvailable ? (
        <View style={styles.buttons}>
          <AppButton label={`اشتراک سالانه · ${MONETIZATION.priceYearlyLabel}`} icon="star-circle-outline" disabled={busy}
            onPress={() => void run(() => subscribe("yearly"), "اشتراک پرو فعال شد. ممنون از حمایت شما!")} />
          <AppButton label={`اشتراک ماهانه · ${MONETIZATION.priceMonthlyLabel}`} tone="soft" disabled={busy}
            onPress={() => void run(() => subscribe("monthly"), "اشتراک پرو فعال شد. ممنون از حمایت شما!")} />
          <AppButton label="بازیابی خرید قبلی" tone="outline" disabled={busy}
            onPress={() => void run(restore, "وضعیت اشتراک بررسی شد.")} />
        </View>
      ) : (
        <Notice text="پرداخت فقط در نسخهٔ نصب‌شده از کافه‌بازار و با نصب بودن برنامهٔ بازار فعال است." />
      )}
      <Text style={[styles.legal, { color: palette.muted }]}>
        پرداخت و تمدید اشتراک از طریق کافه‌بازار انجام می‌شود و لغو آن از بخش «اشتراک‌ها»ی بازار ممکن است. با لغو یا پایان اشتراک، امکانات پرو قفل می‌شود اما داده‌های شما حذف نمی‌شود.
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lock: { flexDirection: "row-reverse", alignItems: "center", gap: 10, padding: 14, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth },
  lockTitle: { fontSize: 14, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  lockMsg: { fontSize: 12, marginTop: 2, textAlign: "right", writingDirection: "rtl" },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingVertical: 5 },
  benefit: { fontSize: 14, fontWeight: "600", textAlign: "right", writingDirection: "rtl", flex: 1 },
  buttons: { gap: 10, marginTop: 10 },
  legal: { fontSize: 11, lineHeight: 18, marginTop: 12, textAlign: "right", writingDirection: "rtl" },
});

/** پیام «به سقف نسخهٔ رایگان رسیدید» با دکمهٔ رفتن به فروشگاه. */
export function UpgradeSheet({ visible, message, onClose }: { visible: boolean; message: string; onClose: () => void }) {
  const router = useRouter();
  return (
    <Sheet visible={visible} title="امکان ویژهٔ پرو" subtitle={message} onClose={onClose}>
      <View style={styles.buttons}>
        <AppButton label="مشاهدهٔ فروشگاه" icon="storefront-outline" onPress={() => { onClose(); router.push("/store" as Href); }} />
        <AppButton label="فعلاً نه" tone="outline" onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** جای محتوای قفل‌شده برای کاربر رایگان. */
export function ProLockCard({ title, message }: { title: string; message: string }) {
  const palette = usePalette();
  const router = useRouter();
  return (
    <View style={[styles.lock, { borderColor: palette.line, backgroundColor: palette.surface }]}>
      <AppIcon name="lock-outline" size={22} color={palette.accent} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.lockTitle, { color: palette.ink }]}>{title}</Text>
        <Text style={[styles.lockMsg, { color: palette.muted }]}>{message}</Text>
      </View>
      <AppButton label="باز کردن" compact tone="soft" onPress={() => router.push("/store" as Href)} />
    </View>
  );
}
