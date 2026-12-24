import { describe, expect, it } from "vitest";

import { buildDocx, buildFilteredReportHtml, buildReportRows, buildXlsx, crc32, filterEntries, reportTotal, zipStore } from "../lib/khodroyar/report";
import type { Vehicle, VehicleEntry } from "../lib/khodroyar/types";

const e = (id: string, vehicleId: string, kind: "expense" | "service", category: string, date: string, amount: number, title = id): VehicleEntry =>
  ({ id, vehicleId, kind, category, date, amount, odometer: 1000, title }) as VehicleEntry;
const entries = [
  e("a", "v1", "expense", "سوخت", "2026-01-10", 100), e("b", "v1", "service", "ترمز", "2026-02-10", 500, "لنت <جلو>"),
  e("c", "v2", "service", "روغن و فیلتر", "2026-03-10", 300), e("d", "v2", "expense", "سوخت", "2026-04-10", 200),
];
const vehicles = [{ id: "v1", name: "پراید", currentKm: 1, createdAt: "" }, { id: "v2", name: "تیبا", currentKm: 1, createdAt: "" }] as Vehicle[];
const meta = { title: "گزارش", vehicleLabel: "همه", kindLabel: "همه", categoryLabel: "همه", rangeLabel: "—" };

describe("filterEntries", () => {
  it("filters by vehicle, kind, category, range and text, newest first", () => {
    expect(filterEntries(entries, {}).map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
    expect(filterEntries(entries, { vehicleId: "v2" }).map((x) => x.id)).toEqual(["d", "c"]);
    expect(filterEntries(entries, { kind: "service" }).map((x) => x.id)).toEqual(["c", "b"]);
    expect(filterEntries(entries, { category: "سوخت" }).map((x) => x.id)).toEqual(["d", "a"]);
    expect(filterEntries(entries, { from: "2026-02-10", to: "2026-03-10" }).map((x) => x.id)).toEqual(["c", "b"]);
    expect(filterEntries(entries, { query: "لنت" }).map((x) => x.id)).toEqual(["b"]);
    expect(filterEntries(entries, { vehicleId: "all", kind: "all", category: "all" })).toHaveLength(4);
    expect(reportTotal(entries)).toBe(1100);
  });
});

describe("report files", () => {
  const rows = buildReportRows(filterEntries(entries, {}), vehicles);
  it("crc32 matches the known check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("zip has valid signatures", () => {
    const zip = zipStore([{ name: "a.txt", data: "hi" }]);
    expect(Array.from(zip.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(Array.from(zip.slice(-22, -18))).toEqual([0x50, 0x4b, 0x05, 0x06]);
  });
  it("builds xlsx/docx/html and escapes markup", () => {
    const xlsx = new TextDecoder().decode(buildXlsx(meta, rows, 1100));
    expect(xlsx).toContain("&lt;جلو&gt;");
    expect(xlsx).not.toContain("<جلو>");
    expect(new TextDecoder().decode(buildDocx(meta, rows, 1100))).toContain("&lt;جلو&gt;");
    const html = buildFilteredReportHtml(meta, rows, 1100);
    expect(html).toContain("&lt;جلو&gt;");
    expect(html).toContain("۱٬۱۰۰".replace("٬", ",")) ;
  });
});
