import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { PaywallSheet } from "@/components/khodroyar/paywall";
import { Text } from "@/components/khodroyar/text";
import { AppButton, AppIcon, Card, ChoiceChip, ChipRow, ConfirmSheet, EmptyState, IconButton, Notice, PageHeader, ScreenShell, Sheet, StatusBadge, TextField, usePalette } from "@/components/khodroyar/ui";
import { daysUntil } from "@/lib/khodroyar/logic";
import { formatJalaliDate, parseJalaliDate } from "@/lib/khodroyar/format";
import { openDocument, pickPrivateDocument, removeDocumentFile } from "@/lib/khodroyar/files";
import { cancelLocalReminder, scheduleDateReminder } from "@/lib/khodroyar/notifications";
import { usePro } from "@/lib/khodroyar/pro";
import { useGarageStore } from "@/lib/khodroyar/store";
import type { DocumentKind, ReminderKind, VehicleDocument } from "@/lib/khodroyar/types";

const KINDS: { kind: DocumentKind; label: string; reminder: ReminderKind }[] = [
  { kind: "insurance", label: "بیمه", reminder: "insurance" },
  { kind: "registration", label: "کارت خودرو", reminder: "other" },
  { kind: "inspection", label: "معاینهٔ فنی", reminder: "inspection" },
  { kind: "invoice", label: "فاکتور", reminder: "other" },
  { kind: "service", label: "سرویس", reminder: "service" },
  { kind: "other", label: "سایر", reminder: "other" },
];

const kindLabel = (kind: DocumentKind) => KINDS.find((item) => item.kind === kind)?.label ?? "سند";

export default function DocumentsScreen() {
  const palette = usePalette();
  const router = useRouter();
  const { isPro } = usePro();
  const { data, addDocument, deleteDocument, addReminder, preferences } = useGarageStore();
  const [sheet, setSheet] = useState(false);
  const [vehicleId, setVehicleId] = useState(data.vehicles[0]?.id ?? "");
  const [kind, setKind] = useState<DocumentKind>("insurance");
  const [title, setTitle] = useState("");
  const [expiry, setExpiry] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState<VehicleDocument | null>(null);
  const [paywall, setPaywall] = useState(false);
  const [saving, setSaving] = useState(false);

  const names = useMemo(() => new Map(data.vehicles.map((v) => [v.id, v.name])), [data.vehicles]);
  const documents = data.documents.filter((d) => !d.sample);

  const save = async () => {
    setError("");
    const parsedExpiry = expiry.trim() ? parseJalaliDate(expiry) : null;
    if (!vehicleId) return setError("ابتدا یک خودرو ثبت و انتخاب کنید.");
    if (!title.trim()) return setError("عنوان سند را بنویسید.");
    if (expiry.trim() && !parsedExpiry) return setError("تاریخ انقضا را به شکل ۱۴۰۵/۰۹/۲۸ بنویسید.");
    setSaving(true);
    try {
      const picked = await pickPrivateDocument();
      if (!picked) { setSaving(false); return; }
      const documentId = addDocument({ ...picked, vehicleId, kind, title: title.trim(), expiryDate: parsedExpiry ?? undefined });
      if (parsedExpiry) {
        const vehicle = data.vehicles.find((v) => v.id === vehicleId);
        const reminder = {
          id: `reminder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          vehicleId, documentId,
          kind: KINDS.find((k) => k.kind === kind)?.reminder ?? "other" as ReminderKind,
          title: `انقضای ${title.trim()}`,
          dueDate: parsedExpiry,
          done: false as const,
        };
        const scheduled = vehicle ? await scheduleDateReminder({ ...reminder }, vehicle.name, preferences.notificationsEnabled) : { notificationId: undefined };
        const { done: _done, ...input } = reminder;
        addReminder({ ...input, notificationId: scheduled.notificationId });
      }
      setSheet(false); setTitle(""); setExpiry("");
      setNotice("سند در فضای خصوصی اپ ذخیره شد و به هیچ سرویسی ارسال نمی‌شود.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "افزودن سند انجام نشد.");
    }
    setSaving(false);
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const reminder = data.reminders.find((r) => r.documentId === deleting.id);
    await cancelLocalReminder(reminder?.notificationId);
    removeDocumentFile(deleting.localUri);
    deleteDocument(deleting.id);
    setDeleting(null);
  };

  const open = async (doc: VehicleDocument) => {
    try { await openDocument(doc.localUri, doc.mimeType); } catch (e) { setNotice(e instanceof Error ? e.message : "باز کردن سند ممکن نشد."); }
  };

  if (!isPro) {
    return (
      <ScreenShell scene="cars">
        <PageHeader eyebrow="خودرویار پرو" title="کیف اسناد" trailing={<IconButton icon="arrow-right" label="بازگشت" onPress={() => router.back()} />} />
        <EmptyState icon="folder-lock-outline" title="کیف اسناد ویژهٔ پرو است" message="عکس یا PDF بیمه، کارت و معاینهٔ فنی را کنار خودرو نگه دارید و برای تاریخ انقضا یادآور بگیرید."
          action={<AppButton label="مشاهدهٔ طرح‌ها" onPress={() => setPaywall(true)} />} />
        <PaywallSheet visible={paywall} onClose={() => setPaywall(false)} />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell scene="cars">
      <PageHeader eyebrow="خودرویار پرو" title="کیف اسناد" subtitle="فایل‌ها فقط روی همین دستگاه می‌مانند"
        trailing={<IconButton icon="arrow-right" label="بازگشت" onPress={() => router.back()} />} />
      {notice ? <Notice text={notice} tone="success" /> : null}
      <AppButton label="افزودن سند" icon="plus" onPress={() => { setError(""); setSheet(true); }} />
      {documents.length === 0 ? (
        <EmptyState icon="file-document-outline" title="هنوز سندی ندارید" message="بیمه‌نامه یا کارت خودرو را اضافه کنید." />
      ) : documents.map((doc) => {
        const left = doc.expiryDate ? daysUntil(doc.expiryDate) : null;
        return (
          <Card key={doc.id}>
            <View style={styles.head}>
              <AppIcon name={doc.mimeType === "application/pdf" ? "file-pdf-box" : "image-outline"} size={24} color={palette.accent} />
              <View style={styles.text}>
                <Text style={[styles.title, { color: palette.ink }]}>{doc.title}</Text>
                <Text style={[styles.sub, { color: palette.muted }]}>{kindLabel(doc.kind)} · {names.get(doc.vehicleId) ?? "خودرو حذف شده"}</Text>
                {doc.expiryDate ? <Text style={[styles.sub, { color: palette.muted }]}>انقضا: {formatJalaliDate(doc.expiryDate)}</Text> : null}
              </View>
              {left !== null ? <StatusBadge label={left < 0 ? "منقضی" : left <= 30 ? "نزدیک انقضا" : "معتبر"} tone={left < 0 ? "overdue" : left <= 30 ? "soon" : "done"} /> : null}
            </View>
            <View style={styles.actions}>
              <AppButton label="باز کردن / اشتراک" tone="soft" compact onPress={() => void open(doc)} style={styles.flex} />
              <AppButton label="حذف" tone="danger" compact onPress={() => setDeleting(doc)} style={styles.flex} />
            </View>
          </Card>
        );
      })}

      <Sheet visible={sheet} title="افزودن سند" subtitle="بعد از ذخیره، فایل را انتخاب می‌کنید (تصویر یا PDF تا ۱۵ مگابایت)" onClose={() => setSheet(false)}>
        <ChipRow>
          {data.vehicles.map((v) => <ChoiceChip key={v.id} label={v.name} selected={vehicleId === v.id} onPress={() => setVehicleId(v.id)} />)}
        </ChipRow>
        <ChipRow>
          {KINDS.map((k) => <ChoiceChip key={k.kind} label={k.label} selected={kind === k.kind} onPress={() => { setKind(k.kind); if (!title) setTitle(k.label); }} />)}
        </ChipRow>
        <TextField label="عنوان" value={title} onChangeText={setTitle} placeholder="مثلاً بیمهٔ بدنه" />
        <TextField label="تاریخ انقضا (اختیاری)" value={expiry} onChangeText={setExpiry} placeholder="۱۴۰۵/۰۹/۲۸" keyboardType="numbers-and-punctuation" helperText="با تاریخ انقضا، یادآور ساخته می‌شود." />
        {error ? <Notice text={error} /> : null}
        <AppButton label={saving ? "در حال ذخیره…" : "انتخاب فایل و ذخیره"} disabled={saving} onPress={() => void save()} />
      </Sheet>

      <ConfirmSheet visible={deleting !== null} title="حذف سند؟" message="فایل سند و یادآور انقضای آن از این دستگاه حذف می‌شود." onCancel={() => setDeleting(null)} onConfirm={() => void confirmDelete()} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  sub: { fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  actions: { flexDirection: "row-reverse", gap: 10, marginTop: 12 },
  flex: { flex: 1 },
});
