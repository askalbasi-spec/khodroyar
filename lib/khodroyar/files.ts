import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

import { createBackup, restoreBackup } from "./backup";
import { buildEntriesCsv, buildReportHtml } from "./export";
import { buildDocx, buildFilteredReportHtml, buildXlsx, type Cell, type ReportMeta } from "./report";
import type { LocalGarageData, VehicleDocumentInput } from "./types";

function stamp(): string {
  return new Date().toISOString().slice(0, 10);
}

async function shareFile(uri: string, mimeType: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("اشتراک‌گذاری فایل در این دستگاه ممکن نیست.");
  await Sharing.shareAsync(uri, { mimeType, dialogTitle });
}

export async function shareCsv(data: LocalGarageData): Promise<void> {
  const file = new File(Paths.cache, `khodroyar-${stamp()}.csv`);
  if (file.exists) file.delete();
  file.create();
  file.write(buildEntriesCsv(data));
  await shareFile(file.uri, "text/csv", "خروجی CSV خودرویار");
}

export async function sharePdf(data: LocalGarageData): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: buildReportHtml(data) });
  await shareFile(uri, "application/pdf", "گزارش PDF خودرویار");
}

export type ReportFormat = "pdf" | "xlsx" | "docx";

/** گزارش فیلترشده را به PDF، Excel یا Word تبدیل و به اشتراک می‌گذارد. */
export async function shareReport(format: ReportFormat, meta: ReportMeta, rows: Cell[][], total: number): Promise<void> {
  if (format === "pdf") {
    const { uri } = await Print.printToFileAsync({ html: buildFilteredReportHtml(meta, rows, total) });
    return shareFile(uri, "application/pdf", "گزارش PDF خودرویار");
  }
  const xlsx = format === "xlsx";
  const file = new File(Paths.cache, `khodroyar-report-${stamp()}.${format}`);
  if (file.exists) file.delete();
  file.create();
  file.write(xlsx ? buildXlsx(meta, rows, total) : buildDocx(meta, rows, total));
  await shareFile(file.uri, xlsx ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx ? "گزارش Excel خودرویار" : "گزارش Word خودرویار");
}

export async function shareBackup(data: LocalGarageData, passphrase: string): Promise<void> {
  const text = createBackup(data, passphrase);
  const file = new File(Paths.cache, `khodroyar-backup-${stamp()}.khbackup`);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await shareFile(file.uri, "application/octet-stream", "پشتیبان رمزنگاری‌شدهٔ خودرویار");
}

/** فایل پشتیبان را می‌گیرد و با گذرواژه بازمی‌کند؛ در صورت نادرستی، خطای BackupError می‌دهد. */
export async function pickAndDecryptBackup(passphrase: string): Promise<LocalGarageData | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const text = await new File(result.assets[0].uri).text();
  return restoreBackup(text, passphrase);
}

export async function pickBackupText(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  return new File(result.assets[0].uri).text();
}

export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/** فایل سند را به پوشهٔ خصوصی اپ کپی می‌کند (نه فقط ارجاع به کش). */
export async function pickPrivateDocument(): Promise<Omit<VehicleDocumentInput, "vehicleId" | "kind" | "title" | "expiryDate"> | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: ALLOWED, copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const mimeType = asset.mimeType ?? "application/octet-stream";
  if (!ALLOWED.includes(mimeType)) throw new Error("فقط تصویر یا PDF پذیرفته می‌شود.");
  if ((asset.size ?? 0) > MAX_DOCUMENT_BYTES) throw new Error("حجم فایل بیش از ۱۵ مگابایت است.");
  const dir = new Directory(Paths.document, "documents");
  if (!dir.exists) dir.create();
  const ext = mimeType === "application/pdf" ? "pdf" : mimeType.split("/")[1] ?? "bin";
  const target = new File(dir, `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`);
  new File(asset.uri).copy(target);
  return { fileName: asset.name, mimeType, fileSize: asset.size ?? target.size ?? 0, localUri: target.uri };
}

export async function openDocument(localUri: string, mimeType: string): Promise<void> {
  if (!localUri || !new File(localUri).exists) throw new Error("فایل این سند روی این دستگاه موجود نیست.");
  await shareFile(localUri, mimeType, "سند خودرو");
}

export function removeDocumentFile(localUri: string): void {
  try {
    if (localUri) {
      const file = new File(localUri);
      if (file.exists) file.delete();
    }
  } catch { /* حذف رکورد مهم‌تر از حذف فایل است */ }
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function pickImageInto(folder: string, previousUri?: string): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: IMAGE_TYPES, copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const mimeType = asset.mimeType ?? "";
  if (!IMAGE_TYPES.includes(mimeType)) throw new Error("فقط تصویر JPG، PNG یا WebP پذیرفته می‌شود.");
  if ((asset.size ?? 0) > 8 * 1024 * 1024) throw new Error("حجم تصویر بیش از ۸ مگابایت است.");
  const dir = new Directory(Paths.document, folder);
  if (!dir.exists) dir.create();
  const target = new File(dir, `${Date.now().toString(36)}.${mimeType.split("/")[1]}`);
  new File(asset.uri).copy(target);
  if (previousUri) removeDocumentFile(previousUri);
  return target.uri;
}

/** تصویر آواتار را انتخاب و در پوشهٔ خصوصی اپ کپی می‌کند. */
export const pickAvatarPhoto = (previousUri?: string) => pickImageInto("avatar", previousUri);

/** عکس فاکتور سابقه را انتخاب و در پوشهٔ خصوصی اپ کپی می‌کند. */
export const pickReceiptPhoto = (previousUri?: string) => pickImageInto("receipts", previousUri);

/** عکس رویداد (مثلاً صحنهٔ تصادف) را در پوشهٔ خصوصی اپ کپی می‌کند. */
export const pickEventPhoto = (previousUri?: string) => pickImageInto("events", previousUri);

/** عکس را مستقیم با دوربین می‌گیرد و در پوشهٔ خصوصی اپ ذخیره می‌کند. */
async function captureImageInto(folder: string, previousUri?: string): Promise<string | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error("اجازهٔ دوربین داده نشد. از تنظیمات گوشی، دسترسی دوربین را برای خودرویار روشن کنید.");
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7, allowsEditing: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const dir = new Directory(Paths.document, folder);
  if (!dir.exists) dir.create();
  const target = new File(dir, `${Date.now().toString(36)}.jpg`);
  new File(asset.uri).copy(target);
  if (previousUri) removeDocumentFile(previousUri);
  return target.uri;
}

export const captureReceiptPhoto = (previousUri?: string) => captureImageInto("receipts", previousUri);
export const captureEventPhoto = (previousUri?: string) => captureImageInto("events", previousUri);
