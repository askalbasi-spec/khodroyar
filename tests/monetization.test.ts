import { describe, expect, it } from "vitest";

import { BackupError, base64ToBytes, bytesToBase64, createBackup, restoreBackup, toPortableData } from "../lib/khodroyar/backup";
import { INTERSTITIAL_MIN_ACTIONS, INTERSTITIAL_MIN_INTERVAL_MS, OFFLINE_GRACE_DAYS, isEntitlementValid, parseCachedEntitlement, pickActiveSubscription, shouldShowInterstitial } from "../lib/khodroyar/entitlement";
import { buildEntriesCsv, buildReportHtml } from "../lib/khodroyar/export";
import type { LocalGarageData } from "../lib/khodroyar/types";

const seq = (start: number) => (n: number) => Uint8Array.from({ length: n }, (_, i) => (start + i) & 255);

const data: LocalGarageData = {
  schemaVersion: 3,
  vehicles: [
    { id: "v1", name: "پراید", currentKm: 100, createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "s1", name: "نمونه", currentKm: 1, createdAt: "2026-01-01T00:00:00.000Z", sample: true },
  ],
  entries: [
    { id: "e1", vehicleId: "v1", kind: "expense", title: "=HYPERLINK(\"x\")", category: "سوخت", amount: 1000, date: "2026-12-19", odometer: 90, fuelLiters: 10, fuelFull: true, note: "a,b\n\"c\"" },
    { id: "e2", vehicleId: "s1", kind: "expense", title: "نمونه", category: "سوخت", amount: 5, date: "2026-12-19", odometer: 1, sample: true },
  ],
  reminders: [{ id: "r1", vehicleId: "v1", kind: "service", title: "روغن", dueKm: 500, done: false, notificationId: "n1" }],
  documents: [{ id: "d1", vehicleId: "v1", kind: "insurance", title: "بیمه", fileName: "a.pdf", mimeType: "application/pdf", fileSize: 1, localUri: "file:///secret/a.pdf", createdAt: "2026-01-01T00:00:00.000Z" }],
  tombstones: {},
};

describe("encrypted backup", () => {
  it("round-trips data without sample rows, local paths and notification ids", () => {
    const text = createBackup(data, "correct horse", seq(1));
    expect(text).not.toContain("پراید");
    const restored = restoreBackup(text, "correct horse");
    expect(restored.vehicles.map((v) => v.id)).toEqual(["v1"]);
    expect(restored.entries.map((e) => e.id)).toEqual(["e1"]);
    expect(restored.documents[0].localUri).toBe("");
    expect(restored.reminders[0]).not.toHaveProperty("notificationId");
  });

  it("rejects a wrong passphrase, tampering and weak passphrases", () => {
    const text = createBackup(data, "correct horse", seq(3));
    expect(() => restoreBackup(text, "wrong passphrase")).toThrowError(BackupError);
    const env = JSON.parse(text);
    const bytes = base64ToBytes(env.data);
    bytes[5] ^= 1;
    env.data = bytesToBase64(bytes);
    expect(() => restoreBackup(JSON.stringify(env), "correct horse")).toThrowError(/نادرست/);
    expect(() => createBackup(data, "short", seq(1))).toThrowError(BackupError);
    expect(() => restoreBackup("not json", "correct horse")).toThrowError(/پشتیبان/);
  });

  it("refuses absurd KDF parameters from untrusted files", () => {
    const env = JSON.parse(createBackup(data, "correct horse", seq(9)));
    env.N = 2 ** 25;
    expect(() => restoreBackup(JSON.stringify(env), "correct horse")).toThrowError(/پشتیبان/);
  });

  it("base64 helpers round-trip every length", () => {
    for (let n = 0; n < 12; n += 1) {
      const bytes = seq(250)(n);
      expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
    }
  });

  it("toPortableData drops samples", () => {
    expect(toPortableData(data).vehicles).toHaveLength(1);
  });
});

describe("exports", () => {
  it("neutralizes spreadsheet formulas and quotes special cells", () => {
    const csv = buildEntriesCsv(data);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"a,b\n""c"""');
    expect(csv).not.toContain("نمونه");
  });

  it("escapes HTML in the PDF report", () => {
    const html = buildReportHtml({ ...data, entries: [{ ...data.entries[0], title: "<script>x</script>" }] });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("pro entitlement", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const iso = (offsetDays: number) => new Date(now - offsetDays * 86_400_000).toISOString();

  it("is valid inside the offline grace window only", () => {
    expect(isEntitlementValid({ active: true, verifiedAt: iso(1) }, now)).toBe(true);
    expect(isEntitlementValid({ active: true, verifiedAt: iso(OFFLINE_GRACE_DAYS + 0.1) }, now)).toBe(false);
    expect(isEntitlementValid({ active: false, verifiedAt: iso(0) }, now)).toBe(false);
    expect(isEntitlementValid(null, now)).toBe(false);
  });

  it("rejects a verification stamp from the future (clock rollback trick)", () => {
    expect(isEntitlementValid({ active: true, verifiedAt: iso(-10) }, now)).toBe(false);
  });

  it("parses the cache defensively and picks only purchased pro skus", () => {
    expect(parseCachedEntitlement("garbage")).toBeNull();
    expect(parseCachedEntitlement(JSON.stringify({ active: "yes" }))).toBeNull();
    expect(parseCachedEntitlement(JSON.stringify({ active: true, verifiedAt: iso(0) }))?.active).toBe(true);
    const list = [{ productId: "other", purchaseState: "PURCHASED" }, { productId: "pro_monthly", purchaseState: "REFUNDED" }, { productId: "pro_yearly", purchaseState: "PURCHASED" }];
    expect(pickActiveSubscription(list, ["pro_monthly", "pro_yearly"])?.productId).toBe("pro_yearly");
    expect(pickActiveSubscription(list.slice(0, 2), ["pro_monthly", "pro_yearly"])).toBeNull();
  });
});

describe("interstitial pacing", () => {
  it("waits for enough actions and a cool-down", () => {
    const now = 1_000_000_000;
    expect(shouldShowInterstitial({ actions: INTERSTITIAL_MIN_ACTIONS - 1, lastShownAt: null }, now)).toBe(false);
    expect(shouldShowInterstitial({ actions: INTERSTITIAL_MIN_ACTIONS, lastShownAt: null }, now)).toBe(true);
    expect(shouldShowInterstitial({ actions: 99, lastShownAt: now - INTERSTITIAL_MIN_INTERVAL_MS + 1000 }, now)).toBe(false);
    expect(shouldShowInterstitial({ actions: 99, lastShownAt: now - INTERSTITIAL_MIN_INTERVAL_MS - 1 }, now)).toBe(true);
  });
});

import { greetingFor, hashPassword, normalizeUsername, parseProfile, validateProfileFields, verifyPassword } from "../lib/khodroyar/profile-logic";
import { buildPalette, resolveThemeId, THEMES } from "../lib/khodroyar/palette";

describe("profile login", () => {
  const rnd = seq(7);
  it("verifies the right password and rejects a wrong one", () => {
    const { salt, hash } = hashPassword("رمز-۱۲۳۴", rnd);
    expect(verifyPassword("رمز-۱۲۳۴", salt, hash)).toBe(true);
    expect(verifyPassword("رمز-۱۲۳۵", salt, hash)).toBe(false);
    expect(verifyPassword("", salt, hash)).toBe(false);
    expect(verifyPassword("x", "%%%", hash)).toBe(false);
    expect(hash).not.toContain("1234");
  });
  it("validates fields", () => {
    const base = { name: "علی", username: "ali13", password: "1234", confirm: "1234", requirePassword: true };
    expect(validateProfileFields(base)).toBeNull();
    expect(validateProfileFields({ ...base, name: " " })).toMatch(/نام/);
    expect(validateProfileFields({ ...base, username: "a" })).toMatch(/نام کاربری/);
    expect(validateProfileFields({ ...base, username: "a b c" })).toMatch(/فاصله/);
    expect(validateProfileFields({ ...base, password: "12", confirm: "12" })).toMatch(/رمز/);
    expect(validateProfileFields({ ...base, confirm: "9999" })).toMatch(/تکرار/);
    expect(validateProfileFields({ name: "علی", username: "ali13", requirePassword: false })).toBeNull();
  });
  it("normalizes usernames and parses stored profiles safely", () => {
    expect(normalizeUsername("  ALI13 ")).toBe("ali13");
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile("{bad")).toBeNull();
    expect(parseProfile(JSON.stringify({ name: "a", username: "b", hash: "x" }))?.hash).toBeUndefined();
    expect(parseProfile(JSON.stringify({ name: "a", username: "b", salt: "s", hash: "h" }))?.hash).toBe("h");
    expect(greetingFor(new Date(2026, 0, 1, 8))).toBe("صبح بخیر");
  });
});

describe("themes", () => {
  it("has ten themes: two free and eight paid with colorful backdrops", () => {
    expect(THEMES).toHaveLength(10);
    expect(THEMES.filter((t) => !t.pro)).toHaveLength(2);
    THEMES.forEach((t) => {
      expect(buildPalette(t.id, "light").colorful).toBe(t.pro);
      expect(buildPalette(t.id, "dark").colorful).toBe(t.pro);
    });
  });
  it("falls back to the classic theme without Pro", () => {
    expect(resolveThemeId("sunset", false)).toBe("classic");
    expect(resolveThemeId("sunset", true)).toBe("sunset");
    expect(resolveThemeId("ocean", false)).toBe("ocean");
  });
});
