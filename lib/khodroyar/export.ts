import { formatJalaliDate, toPersianDigits } from "./format";
import type { LocalGarageData } from "./types";

function csvCell(value: string | number | undefined): string {
  const text = value === undefined ? "" : String(value);
  // جلوگیری از اجرای فرمول در Excel (CSV injection)
  const safe = /^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV با BOM تا Excel فارسی را درست باز کند. تاریخ‌ها هم شمسی هستند و هم میلادی. */
export function buildEntriesCsv(data: LocalGarageData): string {
  const names = new Map(data.vehicles.map((v) => [v.id, v.name]));
  const header = ["خودرو", "نوع", "عنوان", "دسته", "مبلغ (تومان)", "تاریخ شمسی", "تاریخ میلادی", "کیلومتر", "لیتر", "باک کامل", "یادداشت"];
  const rows = data.entries
    .filter((e) => !e.sample)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => [
      names.get(e.vehicleId) ?? "",
      e.kind === "service" ? "سرویس" : "هزینه",
      e.title,
      e.category,
      e.amount,
      formatJalaliDate(e.date),
      e.date,
      e.odometer,
      e.fuelLiters,
      e.fuelLiters === undefined ? "" : e.fuelFull ? "بله" : "خیر",
      e.note,
    ].map(csvCell).join(","));
  return "\uFEFF" + [header.map(csvCell).join(","), ...rows].join("\r\n");
}

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** گزارش PDF (HTML برای expo-print). */
export function buildReportHtml(data: LocalGarageData): string {
  const names = new Map(data.vehicles.map((v) => [v.id, v.name]));
  const entries = data.entries.filter((e) => !e.sample).sort((a, b) => b.date.localeCompare(a.date));
  const total = entries.reduce((sum, e) => sum + e.amount, 0);
  const rows = entries.map((e) => `<tr>
    <td>${esc(toPersianDigits(formatJalaliDate(e.date)))}</td>
    <td>${esc(names.get(e.vehicleId) ?? "")}</td>
    <td>${esc(e.title)}</td>
    <td>${esc(e.category)}</td>
    <td class="n">${esc(toPersianDigits(e.amount.toLocaleString("en-US")))}</td>
    <td class="n">${esc(toPersianDigits(e.odometer.toLocaleString("en-US")))}</td></tr>`).join("");
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"/>
<style>body{font-family:sans-serif;padding:24px;color:#1F2B2A}h1{color:#123B3A;font-size:20px}
table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #D9DED8;padding:6px;text-align:right}
th{background:#E2F2EB}.n{font-variant-numeric:tabular-nums}.t{margin-top:12px;font-weight:700}</style></head><body>
<h1>گزارش هزینه و سرویس خودرو</h1>
<table><thead><tr><th>تاریخ</th><th>خودرو</th><th>عنوان</th><th>دسته</th><th>مبلغ (تومان)</th><th>کیلومتر</th></tr></thead>
<tbody>${rows || '<tr><td colspan="6">رکوردی ثبت نشده است.</td></tr>'}</tbody></table>
<p class="t">جمع کل: ${esc(toPersianDigits(total.toLocaleString("en-US")))} تومان</p></body></html>`;
}
