import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { AppIcon, Card, SectionHeading } from "./ui";
import { Text } from "./text";
import { usePalette } from "@/lib/khodroyar/appearance";
import { formatDecimal, formatKilometers, formatMoney } from "@/lib/khodroyar/format";
import { getVehicleCostReport } from "@/lib/khodroyar/logic";
import type { Palette } from "@/lib/khodroyar/palette";
import { useGarageStore } from "@/lib/khodroyar/store";

/** گزارش هزینهٔ هر کیلومتر و مصرف سوخت برای هر خودرو. */
export function VehicleCostReport({ vehicleId }: { vehicleId?: string }) {
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { data } = useGarageStore();
  const reports = useMemo(() => data.vehicles.filter((vehicle) => !vehicleId || vehicle.id === vehicleId).map((vehicle) => ({ vehicle, report: getVehicleCostReport(data.entries, vehicle.id) })).filter((item) => item.report.count > 0), [data]);
  if (reports.length === 0) return null;
  return (
    <View style={{ gap: 10 }}>
      <SectionHeading title={vehicleId ? "هزینه و مصرف" : "گزارش هزینهٔ هر خودرو"} />
      {reports.map(({ vehicle, report }) => (
        <Card key={vehicle.id} style={styles.card}>
          <View style={styles.head}>
            <AppIcon name="car-outline" size={20} color={palette.accent} />
            <Text style={styles.name}>{vehicle.name}</Text>
            <Text style={styles.total}>{formatMoney(report.total)}</Text>
          </View>
          <View style={styles.stats}>
            <Stat label="هزینه هر کیلومتر" value={report.costPerKm !== null ? formatMoney(report.costPerKm) : "—"} />
            <Stat label="مصرف سوخت" value={report.litersPer100Km !== null ? `${formatDecimal(report.litersPer100Km)} لیتر/۱۰۰ کم` : "—"} />
            <Stat label="مسافت ثبت‌شده" value={report.distance > 0 ? formatKilometers(report.distance) : "—"} />
          </View>
          {report.topCategories.map((item) => (
            <View key={item.category} style={{ gap: 4 }}>
              <View style={styles.catRow}>
                <Text style={styles.catName}>{item.category}</Text>
                <Text style={styles.catAmount}>{formatMoney(item.amount)}</Text>
              </View>
              <View style={styles.track}><View style={[styles.fill, { width: `${Math.max(4, Math.round((item.amount / report.total) * 100))}%`, backgroundColor: palette.chart }]} /></View>
            </View>
          ))}
          {report.costPerKm === null ? <Text style={styles.hint}>برای محاسبهٔ هزینهٔ هر کیلومتر، دست‌کم دو سابقهٔ دارای مبلغ با کیلومتر متفاوت ثبت کنید.</Text> : null}
        </Card>
      ))}
    </View>
  );

  function Stat({ label, value }: { label: string; value: string }) {
    return (
      <View style={styles.stat}>
        <Text style={styles.statValue} numberOfLines={2}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    );
  }
}

const createStyles = (palette: Palette) => StyleSheet.create({
  card: { padding: 14, gap: 12 },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  name: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  total: { color: palette.accent, fontSize: 14, fontWeight: "800", textAlign: "left", writingDirection: "rtl" },
  stats: { flexDirection: "row-reverse", gap: 8 },
  stat: { flex: 1, backgroundColor: palette.greenSoft, borderRadius: 14, padding: 9, gap: 3, alignItems: "center" },
  statValue: { color: palette.ink, fontSize: 12, fontWeight: "800", textAlign: "center", writingDirection: "rtl" },
  statLabel: { color: palette.muted, fontSize: 10, textAlign: "center", writingDirection: "rtl" },
  catRow: { flexDirection: "row-reverse", justifyContent: "space-between" },
  catName: { color: palette.ink, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  catAmount: { color: palette.muted, fontSize: 12, textAlign: "left", writingDirection: "rtl" },
  track: { height: 6, borderRadius: 3, backgroundColor: palette.track, overflow: "hidden", alignItems: "flex-end" },
  fill: { height: "100%", borderRadius: 3 },
  hint: { color: palette.muted, fontSize: 11, lineHeight: 18, textAlign: "right", writingDirection: "rtl" },
});
