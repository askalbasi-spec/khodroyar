export type EntryKind = "expense" | "service";

export type ReminderKind = "service" | "insurance" | "inspection" | "other";

export type ReminderState = "overdue" | "soon" | "upcoming" | "done";

export type DocumentKind = "insurance" | "registration" | "inspection" | "invoice" | "service" | "other";

export interface Vehicle {
  id: string;
  name: string;
  year?: number;
  plate?: string;
  currentKm: number;
  createdAt: string;
  updatedAt?: string;
  sample?: boolean;
}

export interface VehicleEntry {
  id: string;
  vehicleId: string;
  kind: EntryKind;
  title: string;
  category: string;
  amount: number;
  date: string;
  odometer: number;
  fuelLiters?: number;
  fuelFull?: boolean;
  note?: string;
  /** عکس فاکتور (فقط روی همین دستگاه؛ در پشتیبان نمی‌آید) */
  receiptUri?: string;
  updatedAt?: string;
  sample?: boolean;
}

export interface VehicleReminder {
  id: string;
  vehicleId: string;
  kind: ReminderKind;
  title: string;
  dueDate?: string;
  dueKm?: number;
  baseKm?: number;
  done: boolean;
  notificationId?: string;
  documentId?: string;
  kmNotified?: boolean;
  /** برنامهٔ نگهداری پیشگیرانه (PM): با انجام‌شدن، دورهٔ بعدی خودکار ساخته می‌شود */
  intervalKm?: number;
  intervalMonths?: number;
  templateId?: string;
  updatedAt?: string;
  sample?: boolean;
}

export interface VehicleDocument {
  id: string;
  vehicleId: string;
  kind: DocumentKind;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  localUri: string;
  expiryDate?: string;
  createdAt: string;
  updatedAt?: string;
  sample?: boolean;
}

export interface LocalGarageData {
  schemaVersion: 3;
  vehicles: Vehicle[];
  entries: VehicleEntry[];
  reminders: VehicleReminder[];
  documents: VehicleDocument[];
  /** رویدادهای دیگر خودرو (تصادف، خرابی، جریمه و ...) به‌همراه برنامه‌های پیگیری */
  events?: VehicleEvent[];
  tombstones: Record<string, string>;
}

export type EventKind = "accident" | "breakdown" | "fine" | "inspection" | "wash" | "trip" | "modification" | "other";

export interface EventPlan {
  id: string;
  title: string;
  dueDate?: string;
  done: boolean;
  notificationId?: string;
}

export interface VehicleEvent {
  id: string;
  vehicleId: string;
  kind: EventKind;
  title: string;
  date: string;
  odometer?: number;
  cost?: number;
  location?: string;
  note?: string;
  /** عکس رویداد (مثلاً صحنهٔ تصادف)؛ فقط روی همین دستگاه */
  photoUri?: string;
  plans: EventPlan[];
  createdAt: string;
}

export type EventInput = Omit<VehicleEvent, "id" | "createdAt" | "plans"> & { plans?: EventPlan[] };

export interface VehicleInput {
  name: string;
  year?: number;
  plate?: string;
  currentKm: number;
}

export interface EntryInput {
  vehicleId: string;
  kind: EntryKind;
  title: string;
  category: string;
  amount: number;
  date: string;
  odometer: number;
  fuelLiters?: number;
  fuelFull?: boolean;
  note?: string;
  receiptUri?: string;
}

export interface ReminderInput {
  id: string;
  vehicleId: string;
  kind: ReminderKind;
  title: string;
  dueDate?: string;
  dueKm?: number;
  baseKm?: number;
  notificationId?: string;
  documentId?: string;
  intervalKm?: number;
  intervalMonths?: number;
  templateId?: string;
}

export interface VehicleDocumentInput {
  vehicleId: string;
  kind: DocumentKind;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  localUri: string;
  expiryDate?: string;
}

export interface GaragePreferences {
  notificationsEnabled: boolean;
  /** ساعت آلارم موعد (۰ تا ۲۳) */
  alarmHour: number;
  /** هشدار پیش از موعد، به روز (۰ یعنی فقط خود روز موعد) */
  leadDays: number;
  /** یادآور هفتگی برای به‌روزرسانی کیلومتر */
  weeklyKmNudge: boolean;
}

export function migrateLocalGarageData(value: unknown): LocalGarageData | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (![1, 2, 3].includes(Number(record.schemaVersion))) return null;
  if (!Array.isArray(record.vehicles) || !Array.isArray(record.entries) || !Array.isArray(record.reminders)) return null;
  const documents = Array.isArray(record.documents) ? record.documents : [];
  const tombstones = record.tombstones && typeof record.tombstones === "object" && !Array.isArray(record.tombstones)
    ? record.tombstones as Record<string, string>
    : {};
  return {
    schemaVersion: 3,
    vehicles: record.vehicles as Vehicle[],
    entries: record.entries as VehicleEntry[],
    reminders: record.reminders as VehicleReminder[],
    documents: documents as VehicleDocument[],
    events: Array.isArray(record.events) ? record.events as VehicleEvent[] : [],
    tombstones,
  };
}
