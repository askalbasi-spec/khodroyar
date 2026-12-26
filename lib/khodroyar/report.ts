import { formatJalaliDate, toPersianDigits } from "./format";
import { eventKindInfo } from "./events";
import type { EntryKind, LocalGarageData, Vehicle, VehicleEntry } from "./types";

export interface EntryFilter {
  vehicleId?: string;
  kind?: EntryKind | "all";
  category?: string;
  /** تاریخ میلادی ISO، شامل خود روز */
  from?: string;
  to?: string;
  query?: string;
}

export function filterEntries(entries: VehicleEntry[], filter: EntryFilter): VehicleEntry[] {
  const query = filter.query?.trim().toLowerCase();
  return entries
    .filter((entry) => !filter.vehicleId || filter.vehicleId === "all" || entry.vehicleId === filter.vehicleId)
    .filter((entry) => !filter.kind || filter.kind === "all" || entry.kind === filter.kind)
    .filter((entry) => !filter.category || filter.category === "all" || entry.category === filter.category)
    .filter((entry) => !filter.from || entry.date >= filter.from)
    .filter((entry) => !filter.to || entry.date <= filter.to)
    .filter((entry) => !query || `${entry.title} ${entry.category} ${entry.note ?? ""}`.toLowerCase().includes(query))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export interface ReportMeta {
  title: string;
  vehicleLabel: string;
  kindLabel: string;
  categoryLabel: string;
  rangeLabel: string;
}

export const REPORT_HEADERS = ["تاریخ", "خودرو", "نوع", "عنوان", "دسته", "مبلغ (تومان)", "کیلومتر", "یادداشت"];

export type Cell = string | number;

export function buildReportRows(entries: VehicleEntry[], vehicles: Vehicle[]): Cell[][] {
  const names = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle.name]));
  return entries.map((entry) => [
    formatJalaliDate(entry.date),
    names.get(entry.vehicleId) ?? "",
    entry.kind === "service" ? "سرویس" : "هزینه",
    entry.title,
    entry.category,
    entry.amount,
    entry.odometer,
    entry.note ?? "",
  ]);
}

export function reportTotal(entries: VehicleEntry[]): number {
  return entries.reduce((sum, entry) => sum + (entry.amount > 0 ? entry.amount : 0), 0);
}

const xmlEscape = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] as string)
  // حذف نویسه‌های کنترلی غیرمجاز در XML
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

// ---------- ZIP (بدون فشرده‌سازی) ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** ساخت ZIP با روش «ذخیره‌شده» (Store)؛ برای فایل‌های docx/xlsx کافی است و وابستگی تازه‌ای نمی‌خواهد. */
export function zipStore(files: { name: string; data: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (v: number) => [v & 0xff, (v >>> 8) & 0xff];
  const u32 = (v: number) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
  for (const file of files) {
    const name = encoder.encode(file.name);
    const data = encoder.encode(file.data);
    const crc = crc32(data);
    const local = Uint8Array.from([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)]);
    chunks.push(local, name, data);
    central.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name);
    offset += local.length + name.length + data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(centralSize), ...u32(offset), ...u16(0)]);
  const all = [...chunks, ...central, end];
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let pos = 0;
  for (const part of all) { out.set(part, pos); pos += part.length; }
  return out;
}

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// ---------- Excel ----------
function colName(index: number): string {
  return String.fromCharCode(65 + index);
}

export function buildXlsx(meta: ReportMeta, rows: Cell[][], total: number): Uint8Array {
  const infoRows: Cell[][] = [
    [meta.title], [`خودرو: ${meta.vehicleLabel}`], [`نوع: ${meta.kindLabel}`], [`دسته: ${meta.categoryLabel}`], [`بازه: ${meta.rangeLabel}`], [],
  ];
  const all: { cells: Cell[]; style: number }[] = [
    ...infoRows.map((cells, i) => ({ cells, style: i === 0 ? 1 : 0 })),
    { cells: REPORT_HEADERS, style: 1 },
    ...rows.map((cells) => ({ cells, style: 0 })),
    { cells: ["", "", "", "", "جمع کل", total], style: 1 },
  ];
  const sheetRows = all.map((row, r) => {
    const cells = row.cells.map((value, c) => {
      const ref = `${colName(c)}${r + 1}`;
      if (typeof value === "number") return `<c r="${ref}" s="${row.style}"><v>${value}</v></c>`;
      if (value === "") return "";
      return `<c r="${ref}" s="${row.style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
    }).join("");
    return `<row r="${r + 1}">${cells}</row>`;
  }).join("");
  const sheet = `${XML_HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="14" customWidth="1"/><col min="2" max="3" width="14" customWidth="1"/><col min="4" max="5" width="24" customWidth="1"/><col min="6" max="7" width="16" customWidth="1"/><col min="8" max="8" width="30" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData></worksheet>`;
  return zipStore([
    { name: "[Content_Types].xml", data: `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: "_rels/.rels", data: `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: "xl/workbook.xml", data: `${XML_HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="گزارش" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: "xl/_rels/workbook.xml.rels", data: `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: "xl/styles.xml", data: `${XML_HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
    { name: "xl/worksheets/sheet1.xml", data: sheet },
  ]);
}

// ---------- Word ----------
function wPara(text: string, bold = false, size = 22): string {
  return `<w:p><w:pPr><w:bidi/><w:jc w:val="left"/></w:pPr><w:r><w:rPr>${bold ? "<w:b/><w:bCs/>" : ""}<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:rtl/></w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`;
}

export function buildDocx(meta: ReportMeta, rows: Cell[][], total: number): Uint8Array {
  const fmt = (cell: Cell) => (typeof cell === "number" ? toPersianDigits(cell.toLocaleString("en-US")) : toPersianDigits(cell));
  const tc = (value: string, bold: boolean, width: number) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${bold ? '<w:shd w:val="clear" w:color="auto" w:fill="E2F2EB"/>' : ""}</w:tcPr>${wPara(value, bold, 18)}</w:tc>`;
  const widths = [1100, 1300, 800, 2000, 1300, 1300, 1100, 1700];
  const tr = (cells: string[], bold: boolean) => `<w:tr>${cells.map((v, i) => tc(v, bold, widths[i])).join("")}</w:tr>`;
  const table = `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:bidiVisual/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="BBBBBB"/><w:left w:val="single" w:sz="4" w:color="BBBBBB"/><w:bottom w:val="single" w:sz="4" w:color="BBBBBB"/><w:right w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideH w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideV w:val="single" w:sz="4" w:color="BBBBBB"/></w:tblBorders></w:tblPr>${tr(REPORT_HEADERS, true)}${rows.map((row) => tr(row.map(fmt), false)).join("")}</w:tbl>`;
  const body = [
    wPara(meta.title, true, 32),
    wPara(`خودرو: ${meta.vehicleLabel}   |   نوع: ${meta.kindLabel}`),
    wPara(`دسته: ${meta.categoryLabel}   |   بازه: ${meta.rangeLabel}`),
    wPara(`تعداد: ${toPersianDigits(String(rows.length))}   |   جمع کل: ${toPersianDigits(total.toLocaleString("en-US"))} تومان`, true),
    table,
  ].join("");
  return zipStore([
    { name: "[Content_Types].xml", data: `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>` },
    { name: "_rels/.rels", data: `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: "word/document.xml", data: `${XML_HEAD}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900" w:header="400" w:footer="400" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>` },
  ]);
}

// ---------- PDF (HTML برای expo-print) ----------
export function buildFilteredReportHtml(meta: ReportMeta, rows: Cell[][], total: number): string {
  const fmt = (cell: Cell) => xmlEscape(typeof cell === "number" ? toPersianDigits(cell.toLocaleString("en-US")) : toPersianDigits(cell));
  const body = rows.map((row) => `<tr>${row.map((cell, i) => `<td class="${typeof cell === "number" ? "n" : ""}">${fmt(cell)}</td>`).join("")}</tr>`).join("");
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width"/>
<style>body{font-family:sans-serif;padding:22px;color:#1F2B2A}h1{color:#123B3A;font-size:20px;margin:0 0 6px}
.meta{color:#5B6B68;font-size:12px;line-height:1.9;margin-bottom:12px}
table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #D9DED8;padding:5px;text-align:right}
th{background:#E2F2EB}.n{white-space:nowrap}.t{margin-top:12px;font-weight:700}</style></head><body>
<h1>${xmlEscape(meta.title)}</h1>
<div class="meta">خودرو: ${xmlEscape(meta.vehicleLabel)} · نوع: ${xmlEscape(meta.kindLabel)} · دسته: ${xmlEscape(meta.categoryLabel)} · بازه: ${xmlEscape(toPersianDigits(meta.rangeLabel))}</div>
<table><thead><tr>${REPORT_HEADERS.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
<tbody>${body || `<tr><td colspan="${REPORT_HEADERS.length}">موردی با این فیلترها پیدا نشد.</td></tr>`}</tbody></table>
<p class="t">تعداد: ${xmlEscape(toPersianDigits(String(rows.length)))} · جمع کل: ${xmlEscape(toPersianDigits(total.toLocaleString("en-US")))} تومان</p></body></html>`;
}


// ---------- گزارش یکپارچه: هزینه، سرویس، رویداد و موعد ----------
export type ReportSource = "expense" | "service" | "event" | "reminder";

export const SOURCE_LABEL: Record<ReportSource, string> = { expense: "هزینه", service: "سرویس", event: "رویداد", reminder: "موعد" };

export interface ReportItem {
  id: string;
  source: ReportSource;
  /** تاریخ میلادی ISO؛ موعد کیلومتری تاریخ ندارد. */
  date: string;
  vehicleId: string;
  title: string;
  category: string;
  amount: number;
  odometer?: number;
  note?: string;
}

export interface ReportFilter {
  vehicleId?: string;
  /** خالی یا undefined یعنی همهٔ انواع */
  sources?: ReportSource[];
  category?: string;
  from?: string;
  to?: string;
  query?: string;
}

export function buildReportItems(data: Pick<LocalGarageData, "entries" | "reminders"> & { events?: LocalGarageData["events"] }, filter: ReportFilter): ReportItem[] {
  const items: ReportItem[] = [];
  for (const entry of data.entries) {
    if (entry.sample) continue;
    items.push({ id: entry.id, source: entry.kind === "service" ? "service" : "expense", date: entry.date, vehicleId: entry.vehicleId, title: entry.title, category: entry.category, amount: entry.amount, odometer: entry.odometer, note: entry.note });
  }
  for (const event of data.events ?? []) {
    items.push({ id: event.id, source: "event", date: event.date, vehicleId: event.vehicleId, title: event.title, category: eventKindInfo(event.kind).label, amount: event.cost ?? 0, odometer: event.odometer, note: [event.location, event.note].filter(Boolean).join(" · ") || undefined });
  }
  for (const reminder of data.reminders) {
    if (reminder.sample) continue;
    items.push({ id: reminder.id, source: "reminder", date: reminder.dueDate ?? "", vehicleId: reminder.vehicleId, title: reminder.title, category: reminder.done ? "انجام‌شده" : "در انتظار", amount: 0, odometer: reminder.dueKm, note: reminder.dueKm !== undefined && !reminder.dueDate ? "موعد کیلومتری" : undefined });
  }
  const query = filter.query?.trim().toLowerCase();
  const sources = filter.sources && filter.sources.length > 0 ? filter.sources : null;
  return items
    .filter((item) => !filter.vehicleId || filter.vehicleId === "all" || item.vehicleId === filter.vehicleId)
    .filter((item) => !sources || sources.includes(item.source))
    .filter((item) => !filter.category || filter.category === "all" || item.category === filter.category)
    .filter((item) => !filter.from || (item.date !== "" && item.date >= filter.from))
    .filter((item) => !filter.to || (item.date !== "" && item.date <= filter.to))
    .filter((item) => !query || `${item.title} ${item.category} ${item.note ?? ""}`.toLowerCase().includes(query))
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}

export function reportItemRows(items: ReportItem[], vehicles: Vehicle[]): Cell[][] {
  const names = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle.name]));
  return items.map((item) => [
    item.date ? formatJalaliDate(item.date) : "—",
    names.get(item.vehicleId) ?? "",
    SOURCE_LABEL[item.source],
    item.title,
    item.category,
    item.amount,
    item.odometer ?? "",
    item.note ?? "",
  ]);
}

export function reportItemsTotal(items: ReportItem[]): number {
  return items.reduce((sum, item) => sum + (item.amount > 0 ? item.amount : 0), 0);
}
