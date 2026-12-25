import { UpgradeSheet } from "@/components/khodroyar/paywall";
import { FREE_LIMITS, canAddWithin } from "@/lib/khodroyar/entitlement";
import { usePro } from "@/lib/khodroyar/pro";
import { useState, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/khodroyar/text";
import { useRouter } from "expo-router";

import { IranianPlate } from "@/components/khodroyar/IranianPlate";
import { AppButton, AppIcon, Card, ConfirmSheet, EmptyState, IconButton, PageHeader, ScreenShell, Sheet, TextField } from "@/components/khodroyar/ui";
import { usePalette } from "@/lib/khodroyar/appearance";
import type { Palette } from "@/lib/khodroyar/palette";
import { formatKilometers, formatNumber, normalizeDigits, parseIntegerInput } from "@/lib/khodroyar/format";
import { useGarageStore } from "@/lib/khodroyar/store";
import { cancelLocalReminder } from "@/lib/khodroyar/notifications";
import type { Vehicle, VehicleInput } from "@/lib/khodroyar/types";

const blankForm = { name: "", year: "", plate: "", currentKm: "" };

export default function CarsScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { data, addVehicle, updateVehicle, deleteVehicle } = useGarageStore();
  const [sheetVisible, setSheetVisible] = useState(false);
  const { isPro } = usePro();
  const [limitOpen, setLimitOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [deleting, setDeleting] = useState<Vehicle | null>(null);
  const [form, setForm] = useState(blankForm);
  const [error, setError] = useState("");

  const openNew = () => {
    if (!canAddWithin(FREE_LIMITS.vehicles, data.vehicles.length, isPro)) { setLimitOpen(true); return; }
    setEditing(null);
    setForm({ ...blankForm, currentKm: "0" });
    setError("");
    setSheetVisible(true);
  };

  const openEdit = (vehicle: Vehicle) => {
    setEditing(vehicle);
    setForm({
      name: vehicle.name,
      year: vehicle.year ? String(vehicle.year) : "",
      plate: vehicle.plate ?? "",
      currentKm: String(vehicle.currentKm),
    });
    setError("");
    setSheetVisible(true);
  };

  const saveVehicle = () => {
    const currentKm = parseIntegerInput(form.currentKm);
    const year = form.year.trim() ? parseIntegerInput(form.year) : undefined;
    if (!form.name.trim()) return setError("نام خودرو را وارد کنید.");
    if (currentKm === null) return setError("کیلومتر فعلی را با عدد وارد کنید.");
    if (year !== undefined && (year === null || year < 1300 || year > 1500)) return setError("سال ساخت را بررسی کنید.");

    const input: VehicleInput = {
      name: form.name.trim(),
      year: year ?? undefined,
      plate: form.plate.trim() || undefined,
      currentKm,
    };
    if (editing) updateVehicle(editing.id, input);
    else addVehicle(input);
    setSheetVisible(false);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const reminders = data.reminders.filter((reminder) => reminder.vehicleId === deleting.id);
    await Promise.all(reminders.map((reminder) => cancelLocalReminder(reminder.notificationId)));
    deleteVehicle(deleting.id);
    setDeleting(null);
  };

  return (
    <ScreenShell scene="cars">
      <UpgradeSheet visible={limitOpen} message="نسخهٔ رایگان تا ۱ خودرو را پشتیبانی می‌کند. با پرو تعداد خودروها نامحدود است." onClose={() => setLimitOpen(false)} />
      <PageHeader
        eyebrow="پارکینگ خانواده"
        title="خودروها"
        subtitle="مشخصات و کیلومتر خودروهای خود را یک‌جا نگه دارید."
        trailing={<AppButton label="افزودن" icon="plus" compact onPress={openNew} />}
      />

      {data.vehicles.length === 0 ? (
        <EmptyState
          icon="car"
          title="هنوز خودرویی ثبت نشده"
          message="با افزودن اولین خودرو، می‌توانید سوابق و یادآورهایش را ثبت کنید."
          action={<AppButton label="ثبت اولین خودرو" icon="plus" onPress={openNew} />}
        />
      ) : (
        <View style={styles.list}>
          <View style={styles.listIntro}>
            <Text style={styles.countLabel}>{formatNumber(data.vehicles.length)} خودرو</Text>
            <Text style={styles.countHint}>برای هر خودرو، کیلومتر را به‌روز نگه دارید.</Text>
          </View>
          {data.vehicles.map((vehicle) => (
            <VehicleCard
              key={vehicle.id}
              vehicle={vehicle}
              onEdit={() => openEdit(vehicle)}
              onDelete={() => setDeleting(vehicle)}
              onMileage={() => openEdit(vehicle)}
              onRecords={() => router.push("/records")}
            />
          ))}
        </View>
      )}

      <Sheet
        visible={sheetVisible}
        title={editing ? "ویرایش خودرو" : "خودروی تازه"}
        subtitle="اطلاعات پایه را وارد کنید؛ بعداً قابل ویرایش است."
        onClose={() => setSheetVisible(false)}
      >
        <TextField label="نام خودرو" value={form.name} onChangeText={(name) => setForm((current) => ({ ...current, name }))} placeholder="مثلاً دنا پلاس توربو" />
        <View style={styles.twoFields}>
          <View style={styles.flexField}>
            <TextField label="سال ساخت (اختیاری)" value={form.year} onChangeText={(year) => setForm((current) => ({ ...current, year: normalizeDigits(year) }))} placeholder="۱۴۰۳" keyboardType="number-pad" />
          </View>
          <View style={styles.flexField}>
            <TextField label="کیلومتر فعلی" value={form.currentKm} onChangeText={(currentKm) => setForm((current) => ({ ...current, currentKm: normalizeDigits(currentKm) }))} placeholder="۴۸۵۰۰" keyboardType="number-pad" />
          </View>
        </View>
        <TextField label="شماره پلاک (اختیاری)" value={form.plate} onChangeText={(plate) => setForm((current) => ({ ...current, plate }))} placeholder="نمونه: ۲۱ ب ۳۴۵ ایران ۵۵" />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton label={editing ? "ذخیرهٔ تغییرات" : "ثبت خودرو"} icon="check" onPress={saveVehicle} />
      </Sheet>

      <ConfirmSheet
        visible={Boolean(deleting)}
        title="حذف خودرو؟"
        message={`«${deleting?.name ?? "این خودرو"}» و سوابق و یادآورهای متصل به آن حذف می‌شوند.`}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </ScreenShell>
  );
}

function VehicleCard({
  vehicle,
  onEdit,
  onDelete,
  onMileage,
  onRecords,
}: {
  vehicle: Vehicle;
  onEdit: () => void;
  onDelete: () => void;
  onMileage: () => void;
  onRecords: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <Card style={styles.vehicleCard}>
      <View style={styles.cardHeading}>
        <View style={styles.carIcon}><AppIcon name="car-hatchback" size={23} color={palette.accent} /></View>
        <View style={styles.carNameWrap}>
          <View style={styles.nameLine}>
            <Text style={styles.carName} numberOfLines={1}>{vehicle.name}</Text>
            {vehicle.sample ? <View style={styles.sampleTag}><Text style={styles.sampleTagText}>نمونه</Text></View> : null}
          </View>
          <Text style={styles.carMeta}>{vehicle.year ? `${formatNumber(vehicle.year)} · ` : ""}{vehicle.plate ? "پلاک ملی" : "پلاک ثبت نشده"}</Text>
          <IranianPlate plate={vehicle.plate} />
        </View>
        <View style={styles.cardActions}>
          <IconButton icon="pencil-outline" label="ویرایش خودرو" onPress={onEdit} tone="light" />
          <IconButton icon="delete-outline" label="حذف خودرو" onPress={onDelete} tone="danger" />
        </View>
      </View>
      <View style={styles.mileageBlock}>
        <View style={styles.mileageIcon}><AppIcon name="speedometer" size={18} color={palette.accent} /></View>
        <View style={styles.mileageText}>
          <Text style={styles.mileageLabel}>کیلومتر فعلی</Text>
          <Text style={styles.mileageValue}>{formatKilometers(vehicle.currentKm)}</Text>
        </View>
        <Pressable onPress={onMileage} accessibilityRole="button" style={({ pressed }) => [styles.updateMileage, pressed && styles.pressed]}>
          <Text style={styles.updateMileageText}>به‌روزرسانی</Text>
          <AppIcon name="chevron-left" size={16} color={palette.accent} />
        </Pressable>
      </View>
      <View style={styles.cardFooter}>
        <Text style={styles.footerHint}>هزینه‌ها و سرویس‌ها به همین خودرو پیوند می‌خورند.</Text>
        <Pressable onPress={onRecords} accessibilityRole="button" style={styles.historyAction}>
          <AppIcon name="notebook-outline" size={16} color={palette.accent} />
          <Text style={styles.historyText}>سوابق</Text>
        </Pressable>
      </View>
    </Card>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  list: { gap: 13 },
  listIntro: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", marginBottom: 1 },
  countLabel: { color: palette.ink, fontSize: 13, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  countHint: { color: palette.muted, fontSize: 11, textAlign: "right", writingDirection: "rtl" },
  vehicleCard: { padding: 15, gap: 14 },
  cardHeading: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  carIcon: { width: 45, height: 45, borderRadius: 16, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  carNameWrap: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 4 },
  nameLine: { flexDirection: "row-reverse", alignItems: "center", gap: 6, maxWidth: "100%" },
  carName: { color: palette.ink, fontSize: 15, fontWeight: "800", textAlign: "right", writingDirection: "rtl", flexShrink: 1 },
  sampleTag: { backgroundColor: palette.amberSoft, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8 },
  sampleTagText: { color: palette.amberInk, fontSize: 11, fontWeight: "700" },
  carMeta: { color: palette.muted, fontSize: 11, textAlign: "right", writingDirection: "rtl" },
  cardActions: { flexDirection: "row-reverse", gap: 5 },
  mileageBlock: { flexDirection: "row-reverse", alignItems: "center", gap: 10, backgroundColor: palette.surfaceAlt, borderRadius: 17, padding: 11 },
  mileageIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: palette.surface, alignItems: "center", justifyContent: "center" },
  mileageText: { flex: 1, alignItems: "flex-start", gap: 3 },
  mileageLabel: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  mileageValue: { color: palette.ink, fontSize: 13, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  updateMileage: { flexDirection: "row-reverse", alignItems: "center", gap: 2, paddingHorizontal: 4, paddingVertical: 8 },
  updateMileageText: { color: palette.accent, fontSize: 12, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  cardFooter: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8 },
  footerHint: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl", flex: 1 },
  historyAction: { flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingVertical: 5 },
  historyText: { color: palette.accent, fontSize: 11, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  twoFields: { flexDirection: "row-reverse", gap: 10 },
  flexField: { flex: 1 },
  error: { color: palette.coral, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  pressed: { opacity: 0.72 },
});


function useStyles() {
  const palette = usePalette();
  return useMemo(() => createStyles(palette), [palette]);
}
