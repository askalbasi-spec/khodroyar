const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function normalizeDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persianIndex = PERSIAN_DIGITS.indexOf(digit);
    if (persianIndex >= 0) return String(persianIndex);
    return String(ARABIC_DIGITS.indexOf(digit));
  });
}

export function toPersianDigits(value: string): string {
  return value.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function parseIntegerInput(value: string): number | null {
  const normalized = normalizeDigits(value)
    .replace(/[٬,\s]/g, "")
    .replace(/[^\d]/g, "");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function parseDecimalInput(value: string): number | null {
  const normalized = normalizeDigits(value.trim()).replace(/[٬\s]/g, "").replace(/٫/g, ".").replace(/,/g, ".");
  if (!normalized || !/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatDecimal(value: number, fractionDigits = 1): string {
  if (!Number.isFinite(value)) return toPersianDigits("0");
  return new Intl.NumberFormat("fa-IR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatNumber(value: number): string {
  const safeValue = Number.isFinite(value) ? Math.round(value) : 0;
  return toPersianDigits(new Intl.NumberFormat("en-US").format(safeValue));
}

export function formatMoney(value: number): string {
  return `${formatNumber(value)} تومان`;
}

export function formatKilometers(value: number): string {
  return `${formatNumber(value)} کیلومتر`;
}

const persianDateFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  calendar: "persian",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});

const persianDatePartsFormatter = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  calendar: "persian",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function localDateToIso(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isoDateToUtcDate(isoDate: string): Date | null {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function formatJalaliDate(isoDate: string): string {
  const date = isoDateToUtcDate(isoDate);
  if (!date) return "تاریخ نامعتبر";
  return persianDateFormatter.format(date);
}

export function jalaliInputForDate(isoDate: string): string {
  return formatJalaliDate(isoDate);
}

function jalaliParts(date: Date): { year: number; month: number; day: number } | null {
  const parts = persianDatePartsFormatter.formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const year = Number(values.get("year"));
  const month = Number(values.get("month"));
  const day = Number(values.get("day"));
  if (![year, month, day].every(Number.isFinite)) return null;
  return { year, month, day };
}

/** Converts a Persian calendar date (e.g. ۱۴۰۵/۰۹/۲۸) to an ISO Gregorian date. */
export function parseJalaliDate(value: string): string | null {
  const normalized = normalizeDigits(value.trim()).replace(/[.\-]/g, "/");
  const match = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!match) return null;

  const targetYear = Number(match[1]);
  const targetMonth = Number(match[2]);
  const targetDay = Number(match[3]);
  if (targetMonth < 1 || targetMonth > 12 || targetDay < 1 || targetDay > 31) return null;

  // A Jalali year overlaps two Gregorian years. This bounded scan avoids a date-library dependency.
  const start = Date.UTC(targetYear + 621, 0, 1, 12);
  const end = Date.UTC(targetYear + 623, 0, 1, 12);
  for (let timestamp = start; timestamp < end; timestamp += 86_400_000) {
    const date = new Date(timestamp);
    const parts = jalaliParts(date);
    if (parts?.year === targetYear && parts.month === targetMonth && parts.day === targetDay) {
      const year = date.getUTCFullYear();
      const month = String(date.getUTCMonth() + 1).padStart(2, "0");
      const day = String(date.getUTCDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }
  return null;
}

export function getPersianMonthKey(isoDate: string): string | null {
  const date = isoDateToUtcDate(isoDate);
  if (!date) return null;
  const parts = jalaliParts(date);
  return parts ? `${parts.year}-${String(parts.month).padStart(2, "0")}` : null;
}

export function addMonthsToIsoDate(isoDate: string, months: number): string | null {
  const date = isoDateToUtcDate(isoDate);
  if (!date || !Number.isInteger(months)) return null;
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0, 12));
  target.setUTCDate(Math.min(day, target.getUTCDate()));
  const year = target.getUTCFullYear();
  const month = String(target.getUTCMonth() + 1).padStart(2, "0");
  const targetDay = String(target.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${targetDay}`;
}
