import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { UpgradeSheet } from "@/components/khodroyar/paywall";
import { Text } from "@/components/khodroyar/text";
import { AppButton, Card, ChipRow, ChoiceChip, Notice, PageHeader, ScreenShell, SectionHeading, Sheet, TextField, usePalette } from "@/components/khodroyar/ui";
import { shareReport, type ReportFormat } from "@/lib/khodroyar/files";
import { formatJalaliDate, formatMoney, parseJalaliDate } from "@/lib/khodroyar/format";
import { expenseCategories, serviceCategories } from "@/lib/khodroyar/categories";
import { EVENT_KINDS } from "@/lib/khodroyar/events";
import { usePro } from "@/lib/khodroyar/pro";
import { buildReportItems, reportItemRows, reportItemsTotal, SOURCE_LABEL, type ReportSource } from "@/lib/khodroyar/report";
import { useGarageStore } from "@/lib/khodroyar/store";

const SOURCE_CHIPS: { id: ReportSource | "all"; label: string }[] = [
  { id: "all", label: "همه" },
  { id: "expense", label: "هزینه‌ها" },
  { id: "service", label: "سرویس‌ها" },
  { id: "event", label: "رویدادها" },
  { id: "reminder", label: "موعدها و نگهداری" },
];

export default function ReportsScreen() {
  const palette = usePalette();
  const params = useLocalSearchParams<{ vehicle?: string; kind?: string; category?: string; from?: string; to?: string }>();
  const { data } = useGarageStore();
  const { isPro } = usePro();
  const [vehicleId, setVehicleId] = useState(params.vehicle ?? "all");
  const [kind, setKind] = useState<ReportSource | "all">(params.kind === "expense" || params.kind === "service" ? params.kind : "all");
  const [category, setCategory] = useState(params.category ?? "all");
  const [from, setFrom] = useState(params.from ?? "");
  const [to, setTo] = useState(params.to ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<ReportFormat | null>(null);
  const [paywall, setPaywall] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // وقتی از «سوابق» با فیلترهای تازه به این تب می‌آیند، فیلترها اعمال شود.
  useEffect(() => {
    if (params.vehicle) setVehicleId(params.vehicle);
    if (params.kind) setKind(params.kind === "expense" || params.kind === "service" ? params.kind : "all");
    if (params.category) setCategory(params.category);
    if (params.from !== undefined) setFrom(params.from);
    if (params.to !== undefined) setTo(params.to);
  }, [params.vehicle, params.kind, params.category, params.from, params.to]);

  const categories = useMemo(() => {
    const entryBase = kind === "expense" ? expenseCategories : kind === "service" ? serviceCategories : [...expenseCategories, ...serviceCategories];
    const base = kind === "event" ? EVENT_KINDS.map((item) => item.label) : kind === "reminder" ? ["در انتظار", "انجام‌شده"] : kind === "all" ? [...entryBase, ...EVENT_KINDS.map((item) => item.label), "در انتظار", "انجام‌شده"] : entryBase;
    return [...new Set([...base, ...(kind === "event" || kind === "reminder" ? [] : data.entries.map((entry) => entry.category))])];
  }, [kind, data.entries]);

  const fromIso = from.trim() ? parseJalaliDate(from) : undefined;
  const toIso = to.trim() ? parseJalaliDate(to) : undefined;
  const dateError = (from.trim() && !fromIso) || (to.trim() && !toIso) ? "تاریخ را به شکل ۱۴۰۵/۰۱/۰۱ وارد کنید." : "";
  const entries = useMemo(() => buildReportItems(data, { vehicleId, sources: kind === "all" ? undefined : [kind], category, from: fromIso ?? undefined, to: toIso ?? undefined }), [data, vehicleId, kind, category, fromIso, toIso]);
  const total = reportItemsTotal(entries);

  const run = async (format: ReportFormat) => {
    if (!isPro) return setPaywall(true);
    if (dateError) return setMessage(dateError);
    if (entries.length === 0) return setMessage("با این فیلترها موردی برای گزارش نیست.");
    setMessage(""); setBusy(format);
    try {
      const vehicle = data.vehicles.find((item) => item.id === vehicleId);
      await shareReport(format, {
        title: "گزارش خودرو (هزینه، سرویس، رویداد و موعد)",
        vehicleLabel: vehicle?.name ?? "همهٔ خودروها",
        kindLabel: kind === "all" ? "همه" : SOURCE_LABEL[kind],
        categoryLabel: category === "all" ? "همه" : category,
        rangeLabel: from.trim() || to.trim() ? `${from.trim() || "ابتدا"} تا ${to.trim() || "امروز"}` : "همهٔ زمان‌ها",
      }, reportItemRows(entries, data.vehicles), total);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "ساخت گزارش انجام نشد.");
    } finally { setBusy(null); }
  };

  return (
    <ScreenShell scene="records">
      <PageHeader eyebrow="خودرویار" title="گزارش‌گیری" subtitle="هزینه، سرویس، رویداد و موعد با فیلتر خودرو و عملیات" />

      <Card>
        <Text style={[styles.label, { color: palette.ink }]}>خودرو</Text>
        <ChipRow>
          <ChoiceChip label="همهٔ خودروها" selected={vehicleId === "all"} onPress={() => setVehicleId("all")} />
          {data.vehicles.map((vehicle) => <ChoiceChip key={vehicle.id} label={vehicle.name} icon="car-outline" selected={vehicleId === vehicle.id} onPress={() => setVehicleId(vehicle.id)} />)}
        </ChipRow>
        <Text style={[styles.label, { color: palette.ink }]}>نوع عملیات</Text>
        <ChipRow>
          {SOURCE_CHIPS.map((item) => <ChoiceChip key={item.id} label={item.label} selected={kind === item.id} onPress={() => { setKind(item.id); setCategory("all"); }} />)}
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
            <Text style={[styles.rowText, { color: palette.ink }]} numberOfLines={1}>{SOURCE_LABEL[entry.source]} · {entry.title} · {entry.category}</Text>
            <Text style={[styles.rowAmount, { color: palette.muted }]}>{formatMoney(entry.amount)}</Text>
          </View>
        ))}
        {entries.length > 5 ? <Text style={[styles.small, { color: palette.muted }]}>و {(entries.length - 5).toLocaleString("fa-IR")} مورد دیگر…</Text> : null}
        {entries.length === 0 ? <Text style={[styles.small, { color: palette.muted, textAlign: "center" }]}>با این فیلترها موردی پیدا نشد.</Text> : null}
        <AppButton label="مشاهدهٔ پیش‌نمایش کامل" icon="eye-outline" tone="soft" disabled={entries.length === 0} onPress={() => { if (dateError) setMessage(dateError); else setPreviewOpen(true); }} />
      </Card>

      <Sheet visible={previewOpen} title="پیش‌نمایش کامل گزارش" subtitle={`${entries.length.toLocaleString("fa-IR")} مورد · جمع ${formatMoney(total)}`} onClose={() => setPreviewOpen(false)}>
        {entries.map((entry) => (
          <View key={entry.id} style={[styles.previewRow, { borderColor: palette.line }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowText, { color: palette.ink, fontWeight: "700" }]}>{entry.title}</Text>
              <Text style={[styles.small, { color: palette.muted }]}>
                {SOURCE_LABEL[entry.source]} · {entry.category} · {data.vehicles.find((v) => v.id === entry.vehicleId)?.name ?? "—"} · {entry.date ? formatJalaliDate(entry.date) : "بدون تاریخ"}
              </Text>
            </View>
            {entry.amount > 0 ? <Text style={[styles.rowAmount, { color: palette.accent }]}>{formatMoney(entry.amount)}</Text> : null}
          </View>
        ))}
      </Sheet>

      {message ? <Notice text={message} /> : null}
      <AppButton label={busy === "pdf" ? "در حال ساخت…" : "خروجی PDF"} icon="file-pdf-box" disabled={busy !== null} onPress={() => void run("pdf")} />
      <AppButton label={busy === "xlsx" ? "در حال ساخت…" : "خروجی Excel (xlsx)"} icon="file-excel-outline" tone="soft" disabled={busy !== null} onPress={() => void run("xlsx")} />
      <AppButton label={busy === "docx" ? "در حال ساخت…" : "خروجی Word (docx)"} icon="file-word-outline" tone="soft" disabled={busy !== null} onPress={() => void run("docx")} />
      {!isPro ? <Text style={[styles.small, { color: palette.muted }]}>خروجی گرفتن ویژهٔ نسخهٔ پرو است؛ پیش‌نمایش رایگان است.</Text> : null}
      <UpgradeSheet visible={paywall} message="خروجی PDF، اکسل و ورد ویژهٔ پرو است؛ پیش‌نمایش رایگان است." onClose={() => setPaywall(false)} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  previewRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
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
