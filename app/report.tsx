import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { PaywallSheet } from "@/components/khodroyar/paywall";
import { Text } from "@/components/khodroyar/text";
import { AppButton, Card, ChipRow, ChoiceChip, IconButton, Notice, ScreenShell, SectionHeading, TextField, usePalette } from "@/components/khodroyar/ui";
import { shareReport, type ReportFormat } from "@/lib/khodroyar/files";
import { formatMoney, parseJalaliDate } from "@/lib/khodroyar/format";
import { expenseCategories, serviceCategories } from "@/lib/khodroyar/categories";
import { usePro } from "@/lib/khodroyar/pro";
import { buildReportRows, filterEntries, reportTotal } from "@/lib/khodroyar/report";
import { useGarageStore } from "@/lib/khodroyar/store";
import type { EntryKind } from "@/lib/khodroyar/types";

const KIND_LABEL: Record<string, string> = { all: "همه", expense: "هزینه‌ها", service: "سرویس‌ها" };

export default function ReportScreen() {
  const palette = usePalette();
  const router = useRouter();
  const params = useLocalSearchParams<{ vehicle?: string; kind?: string; category?: string; from?: string; to?: string }>();
  const { data } = useGarageStore();
  const { isPro } = usePro();
  const [vehicleId, setVehicleId] = useState(params.vehicle ?? "all");
  const [kind, setKind] = useState<EntryKind | "all">((params.kind as EntryKind | "all") ?? "all");
  const [category, setCategory] = useState(params.category ?? "all");
  const [from, setFrom] = useState(params.from ?? "");
  const [to, setTo] = useState(params.to ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<ReportFormat | null>(null);
  const [paywall, setPaywall] = useState(false);

  const categories = useMemo(() => {
    const base = kind === "expense" ? expenseCategories : kind === "service" ? serviceCategories : [...expenseCategories, ...serviceCategories];
    return [...new Set([...base, ...data.entries.map((entry) => entry.category)])];
  }, [kind, data.entries]);

  const fromIso = from.trim() ? parseJalaliDate(from) : undefined;
  const toIso = to.trim() ? parseJalaliDate(to) : undefined;
  const dateError = (from.trim() && !fromIso) || (to.trim() && !toIso) ? "تاریخ را به شکل ۱۴۰۵/۰۱/۰۱ وارد کنید." : "";
  const entries = useMemo(() => filterEntries(data.entries.filter((entry) => !entry.sample), { vehicleId, kind, category, from: fromIso ?? undefined, to: toIso ?? undefined }), [data.entries, vehicleId, kind, category, fromIso, toIso]);
  const total = reportTotal(entries);

  const run = async (format: ReportFormat) => {
    if (!isPro) return setPaywall(true);
    if (dateError) return setMessage(dateError);
    if (entries.length === 0) return setMessage("با این فیلترها موردی برای گزارش نیست.");
    setMessage(""); setBusy(format);
    try {
      const vehicle = data.vehicles.find((item) => item.id === vehicleId);
      await shareReport(format, {
        title: "گزارش هزینه و سرویس خودرو",
        vehicleLabel: vehicle?.name ?? "همهٔ خودروها",
        kindLabel: KIND_LABEL[kind],
        categoryLabel: category === "all" ? "همه" : category,
        rangeLabel: from.trim() || to.trim() ? `${from.trim() || "ابتدا"} تا ${to.trim() || "امروز"}` : "همهٔ زمان‌ها",
      }, buildReportRows(entries, data.vehicles), total);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "ساخت گزارش انجام نشد.");
    } finally { setBusy(null); }
  };

  return (
    <ScreenShell scene="records">
      <View style={styles.top}>
        <IconButton icon="arrow-right" label="بازگشت" onPress={() => router.back()} />
        <Text style={[styles.title, { color: palette.ink }]}>گزارش‌گیری</Text>
      </View>

      <Card>
        <Text style={[styles.label, { color: palette.ink }]}>خودرو</Text>
        <ChipRow>
          <ChoiceChip label="همهٔ خودروها" selected={vehicleId === "all"} onPress={() => setVehicleId("all")} />
          {data.vehicles.map((vehicle) => <ChoiceChip key={vehicle.id} label={vehicle.name} icon="car-outline" selected={vehicleId === vehicle.id} onPress={() => setVehicleId(vehicle.id)} />)}
        </ChipRow>
        <Text style={[styles.label, { color: palette.ink }]}>نوع عملیات</Text>
        <ChipRow>
          {(["all", "expense", "service"] as const).map((item) => <ChoiceChip key={item} label={KIND_LABEL[item]} selected={kind === item} onPress={() => { setKind(item); setCategory("all"); }} />)}
        </ChipRow>
        <Text style={[styles.label, { color: palette.ink }]}>خدمت یا دستهٔ هزینه</Text>
        <ChipRow>
          <ChoiceChip label="همه" selected={category === "all"} onPress={() => setCategory("all")} />
          {categories.map((item) => <ChoiceChip key={item} label={item} selected={category === item} onPress={() => setCategory(item)} />)}
        </ChipRow>
        <View style={styles.two}>
          <View style={{ flex: 1 }}><TextField label="از تاریخ (شمسی)" value={from} onChangeText={setFrom} placeholder="۱۴۰۵/۰۱/۰۱" /></View>
          <View style={{ flex: 1 }}><TextField label="تا تاریخ (شمسی)" value={to} onChangeText={setTo} placeholder="۱۴۰۵/۱۲/۲۹" /></View>
        </View>
        {dateError ? <Notice text={dateError} /> : null}
      </Card>

      <SectionHeading title="پیش‌نمایش گزارش" />
      <Card>
        <View style={styles.sum}>
          <View style={styles.sumItem}><Text style={[styles.big, { color: palette.accent }]}>{entries.length.toLocaleString("fa-IR")}</Text><Text style={[styles.small, { color: palette.muted }]}>مورد</Text></View>
          <View style={styles.sumItem}><Text style={[styles.big, { color: palette.accent }]}>{formatMoney(total)}</Text><Text style={[styles.small, { color: palette.muted }]}>جمع هزینه</Text></View>
        </View>
        {entries.slice(0, 5).map((entry) => (
          <View key={entry.id} style={styles.row}>
            <Text style={[styles.rowText, { color: palette.ink }]} numberOfLines={1}>{entry.title} · {entry.category}</Text>
            <Text style={[styles.rowAmount, { color: palette.muted }]}>{formatMoney(entry.amount)}</Text>
          </View>
        ))}
        {entries.length > 5 ? <Text style={[styles.small, { color: palette.muted }]}>و {(entries.length - 5).toLocaleString("fa-IR")} مورد دیگر…</Text> : null}
      </Card>

      {message ? <Notice text={message} /> : null}
      <AppButton label={busy === "pdf" ? "در حال ساخت…" : "خروجی PDF"} icon="file-pdf-box" disabled={busy !== null} onPress={() => void run("pdf")} />
      <AppButton label={busy === "xlsx" ? "در حال ساخت…" : "خروجی Excel (xlsx)"} icon="file-excel-outline" tone="soft" disabled={busy !== null} onPress={() => void run("xlsx")} />
      <AppButton label={busy === "docx" ? "در حال ساخت…" : "خروجی Word (docx)"} icon="file-word-outline" tone="soft" disabled={busy !== null} onPress={() => void run("docx")} />
      {!isPro ? <Text style={[styles.small, { color: palette.muted }]}>خروجی گرفتن ویژهٔ نسخهٔ پرو است؛ پیش‌نمایش رایگان است.</Text> : null}
      <PaywallSheet visible={paywall} onClose={() => setPaywall(false)} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  title: { fontSize: 22, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  label: { fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  two: { flexDirection: "row-reverse", gap: 10 },
  sum: { flexDirection: "row-reverse", gap: 10 },
  sumItem: { flex: 1, alignItems: "center", gap: 3 },
  big: { fontSize: 18, fontWeight: "800", textAlign: "center" },
  small: { fontSize: 11, textAlign: "right", writingDirection: "rtl" },
  row: { flexDirection: "row-reverse", justifyContent: "space-between", gap: 8 },
  rowText: { flex: 1, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  rowAmount: { fontSize: 12, textAlign: "left" },
});
