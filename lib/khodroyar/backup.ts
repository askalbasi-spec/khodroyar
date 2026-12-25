import { gcm } from "@noble/ciphers/aes.js";
import { scrypt } from "@noble/hashes/scrypt.js";

import { migrateLocalGarageData } from "./types";
import type { LocalGarageData } from "./types";

/**
 * پشتیبان رمزنگاری‌شده: scrypt (مشتق‌سازی کلید از گذرواژه) + AES-256-GCM.
 * GCM اصالت را هم تضمین می‌کند؛ گذرواژهٔ اشتباه یا فایل دستکاری‌شده هرگز بازیابی نمی‌شود.
 * مسیر فایل‌های پیوست (localUri) در پشتیبان نمی‌آید چون فقط روی همان دستگاه معتبر است.
 */
const FORMAT = "khodroyar-backup";
const SCRYPT = { N: 2 ** 14, r: 8, p: 1, dkLen: 32 } as const;
export const MIN_PASSPHRASE_LENGTH = 8;

export type RandomBytes = (length: number) => Uint8Array;

export interface BackupEnvelope {
  format: typeof FORMAT;
  version: 1;
  kdf: "scrypt";
  N: number;
  r: number;
  p: number;
  salt: string;
  nonce: string;
  data: string;
}

export class BackupError extends Error {
  constructor(public code: "weak-passphrase" | "invalid-file" | "wrong-passphrase" | "invalid-data", message: string) {
    super(message);
  }
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += ALPHABET[(triple >> 18) & 63] + ALPHABET[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? ALPHABET[(triple >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? ALPHABET[triple & 63] : "=";
  }
  return out;
}

export function base64ToBytes(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, "");
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const chunk = [0, 1, 2, 3].map((k) => (i + k < clean.length ? ALPHABET.indexOf(clean[i + k]) : 0));
    const triple = (chunk[0] << 18) | (chunk[1] << 12) | (chunk[2] << 6) | chunk[3];
    out.push((triple >> 16) & 255);
    if (i + 2 < clean.length) out.push((triple >> 8) & 255);
    if (i + 3 < clean.length) out.push(triple & 255);
  }
  return Uint8Array.from(out);
}

function defaultRandom(length: number): Uint8Array {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Crypto = require("expo-crypto") as typeof import("expo-crypto");
  return Crypto.getRandomBytes(length);
}

function deriveKey(passphrase: string, salt: Uint8Array, params: { N: number; r: number; p: number }): Uint8Array {
  return scrypt(new TextEncoder().encode(passphrase.normalize("NFKC")), salt, { ...params, dkLen: SCRYPT.dkLen });
}

/** نسخهٔ قابل‌حمل داده: بدون مسیر فایل‌های محلی و بدون دادهٔ نمونه. */
export function toPortableData(data: LocalGarageData): LocalGarageData {
  return {
    ...data,
    vehicles: data.vehicles.filter((item) => !item.sample),
    entries: data.entries.filter((item) => !item.sample).map(({ receiptUri: _r, ...rest }) => rest),
    reminders: data.reminders.filter((item) => !item.sample).map(({ notificationId: _n, ...rest }) => rest),
    documents: data.documents.filter((item) => !item.sample).map((item) => ({ ...item, localUri: "" })),
    events: (data.events ?? []).map(({ photoUri: _p, ...rest }) => rest),
  };
}

export function createBackup(data: LocalGarageData, passphrase: string, random: RandomBytes = defaultRandom): string {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new BackupError("weak-passphrase", `گذرواژه باید دست‌کم ${MIN_PASSPHRASE_LENGTH} نویسه باشد.`);
  }
  const salt = random(16);
  const nonce = random(12);
  const key = deriveKey(passphrase, salt, SCRYPT);
  const plain = new TextEncoder().encode(JSON.stringify(toPortableData(data)));
  const cipher = gcm(key, nonce).encrypt(plain);
  const envelope: BackupEnvelope = {
    format: FORMAT,
    version: 1,
    kdf: "scrypt",
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
    salt: bytesToBase64(salt),
    nonce: bytesToBase64(nonce),
    data: bytesToBase64(cipher),
  };
  return JSON.stringify(envelope);
}

export function restoreBackup(text: string, passphrase: string): LocalGarageData {
  let envelope: BackupEnvelope;
  try {
    envelope = JSON.parse(text) as BackupEnvelope;
  } catch {
    throw new BackupError("invalid-file", "این فایل پشتیبان خودرویار نیست.");
  }
  if (
    !envelope || envelope.format !== FORMAT || envelope.version !== 1 || envelope.kdf !== "scrypt" ||
    typeof envelope.salt !== "string" || typeof envelope.nonce !== "string" || typeof envelope.data !== "string" ||
    !Number.isInteger(envelope.N) || !Number.isInteger(envelope.r) || !Number.isInteger(envelope.p) ||
    envelope.N > 2 ** 17 || envelope.N < 2 ** 10 || envelope.r > 16 || envelope.p > 4
  ) {
    throw new BackupError("invalid-file", "این فایل پشتیبان خودرویار نیست.");
  }
  let plain: Uint8Array;
  try {
    const key = deriveKey(passphrase, base64ToBytes(envelope.salt), envelope);
    plain = gcm(key, base64ToBytes(envelope.nonce)).decrypt(base64ToBytes(envelope.data));
  } catch {
    throw new BackupError("wrong-passphrase", "گذرواژه نادرست است یا فایل آسیب دیده است.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw new BackupError("invalid-data", "محتوای پشتیبان معتبر نیست.");
  }
  const migrated = migrateLocalGarageData(parsed);
  if (!migrated) throw new BackupError("invalid-data", "محتوای پشتیبان معتبر نیست.");
  return migrated;
}
