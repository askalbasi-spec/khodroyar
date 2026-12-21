import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./text";

import { Card } from "./ui";
import { usePalette } from "@/lib/khodroyar/appearance";
import type { Palette } from "@/lib/khodroyar/palette";
import { formatDecimal, formatMoney } from "@/lib/khodroyar/format";
import { getCurrentMonthCategoryTotals, getFleetCostPerKm, getFuelConsumption, getMonthlySpendSeries } from "@/lib/khodroyar/logic";
import type { Vehicle, VehicleEntry } from "@/lib/khodroyar/types";

export function ExpenseAnalytics({
  entries,
  vehicles,
  referenceDate,
}: {
  entries: VehicleEntry[];
  vehicles: Vehicle[];
  referenceDate: string;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const months = getMonthlySpendSeries(entries, referenceDate, 6);
  const categories = getCurrentMonthCategoryTotals(entries, referenceDate).slice(0, 4);
  const maxMonth = Math.max(1, ...months.map((item) => item.total));
  const maxCategory = Math.max(1, ...categories.map((item) => item.total));
  const costPerKm = getFleetCostPerKm(entries);
  const fuelConsumption = vehicles
    .map((vehicle) => ({ vehicle, value: getFuelConsumption(entries, vehicle.id) }))
    .filter((item): item is { vehicle: Vehicle; value: number } => item.value !== null);

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headingText}>
          <Text style={styles.title}>تحلیل هزینه‌ها</Text>
          <Text style={styles.caption}>روند شش‌ماهه و سهم دسته‌های این ماه</Text>
        </View>
        <View style={styles.monthTotal}>
          <Text style={styles.monthTotalLabel}>این ماه</Text>
          <Text style={styles.monthTotalValue} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(months[months.length - 1]?.total ?? 0)}
          </Text>
        </View>
      </View>

      <View accessibilityLabel="نمودار هزینهٔ شش ماه اخیر" style={styles.chart}>
        {months.map((month) => {
          const height = month.total > 0 ? Math.max(8, Math.round((month.total / maxMonth) * 100)) : 0;
          return (
            <View key={month.key} style={styles.barColumn}>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { height: `${height}%` }]} />
              </View>
              <Text style={styles.monthLabel}>{month.label}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.categorySection}>
        {categories.length ? categories.map((item) => (
          <View key={item.category} style={styles.categoryRow}>
            <View style={styles.categoryHeader}>
              <Text style={styles.categoryName} numberOfLines={1}>{item.category}</Text>
              <Text style={styles.categoryAmount} numberOfLines={1}>{formatMoney(item.total)}</Text>
            </View>
            <View style={styles.shareTrack}>
              <View style={[styles.shareFill, { width: `${Math.max(4, (item.total / maxCategory) * 100)}%` }]} />
            </View>
          </View>
        )) : (
          <Text style={styles.emptyCaption}>برای دیدن سهم دسته‌ها، هزینه یا سرویس این ماه را ثبت کنید.</Text>
        )}
      </View>

      <View style={styles.costMetric}>
        <View style={styles.metricIcon}><Text style={styles.metricIconText}>↔</Text></View>
        <View style={styles.metricText}>
          <Text style={styles.metricTitle}>میانگین هزینه به‌ازای هر کیلومتر</Text>
          <Text style={styles.metricCaption}>برآورد از مبلغ سوابق و اختلاف کیلومتر ثبت‌شدهٔ خودروها</Text>
        </View>
        <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit>
          {costPerKm === null ? "—" : `${formatMoney(costPerKm)} / کیلومتر`}
        </Text>
      </View>

      <View style={styles.fuelSection}>
        <View style={styles.fuelHeading}>
          <Text style={styles.fuelTitle}>مصرف سوخت ثبت‌شده</Text>
          <Text style={styles.fuelCaption}>میان دو سوخت‌گیری با باک کامل</Text>
        </View>
        {fuelConsumption.length ? fuelConsumption.map(({ vehicle, value }) => (
          <View key={vehicle.id} style={styles.fuelRow}>
            <Text style={styles.fuelVehicle} numberOfLines={1}>{vehicle.name}</Text>
            <Text style={styles.fuelValue}>{formatDecimal(value, 1)} لیتر / ۱۰۰ کیلومتر</Text>
          </View>
        )) : (
          <Text style={styles.emptyCaption}>برای محاسبه، مقدار لیتر و وضعیت باک را هنگام سوخت‌گیری ثبت کنید.</Text>
        )}
      </View>
    </Card>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  card: { padding: 16, gap: 14 },
  header: { flexDirection: "row-reverse", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  headingText: { flex: 1, alignItems: "flex-start", gap: 4 },
  title: { color: palette.ink, fontSize: 15, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  caption: { color: palette.muted, fontSize: 12, lineHeight: 16, textAlign: "right", writingDirection: "rtl" },
  monthTotal: { maxWidth: 135, alignItems: "flex-end", gap: 3 },
  monthTotalLabel: { color: palette.muted, fontSize: 11, writingDirection: "rtl" },
  monthTotalValue: { color: palette.accent, fontSize: 12, fontWeight: "800", textAlign: "right", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  chart: { height: 108, flexDirection: "row-reverse", alignItems: "stretch", justifyContent: "space-between", gap: 7, paddingTop: 4 },
  barColumn: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 6 },
  barTrack: { height: 82, width: "100%", maxWidth: 30, alignItems: "center", justifyContent: "flex-end", overflow: "hidden", borderRadius: 8, backgroundColor: palette.track },
  barFill: { width: "100%", borderRadius: 7, backgroundColor: palette.petrol },
  monthLabel: { color: palette.muted, fontSize: 11, fontVariant: ["tabular-nums"] },
  categorySection: { gap: 9 },
  categoryRow: { gap: 5 },
  categoryHeader: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 },
  categoryName: { color: palette.ink, fontSize: 12, fontWeight: "700", textAlign: "right", writingDirection: "rtl", flex: 1 },
  categoryAmount: { color: palette.muted, fontSize: 12, textAlign: "left", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  shareTrack: { height: 5, borderRadius: 4, overflow: "hidden", backgroundColor: palette.track, alignItems: "flex-end" },
  shareFill: { height: "100%", borderRadius: 4, backgroundColor: palette.chart },
  costMetric: { flexDirection: "row-reverse", alignItems: "center", gap: 9, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 12 },
  metricIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  metricIconText: { color: palette.accent, fontSize: 18, fontWeight: "800" },
  metricText: { flex: 1, gap: 3, alignItems: "flex-start" },
  metricTitle: { color: palette.ink, fontSize: 12, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  metricCaption: { color: palette.muted, fontSize: 8, lineHeight: 13, textAlign: "right", writingDirection: "rtl" },
  metricValue: { maxWidth: 110, color: palette.accent, fontSize: 12, fontWeight: "800", textAlign: "left", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  fuelSection: { gap: 8, borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 12 },
  fuelHeading: { flexDirection: "row-reverse", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  fuelTitle: { color: palette.ink, fontSize: 11, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  fuelCaption: { color: palette.muted, fontSize: 11, textAlign: "left", writingDirection: "rtl" },
  fuelRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 },
  fuelVehicle: { color: palette.muted, flex: 1, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  fuelValue: { color: palette.accent, fontSize: 12, fontWeight: "800", textAlign: "left", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  emptyCaption: { color: palette.muted, fontSize: 12, lineHeight: 16, textAlign: "right", writingDirection: "rtl" },
});


function useStyles() {
  const palette = usePalette();
  return useMemo(() => createStyles(palette), [palette]);
}
