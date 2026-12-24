import { scrypt } from "@noble/hashes/scrypt.js";

import { base64ToBytes, bytesToBase64 } from "./backup";

/**
 * قفل ورود محلی: فقط جلوی باز شدن اپ توسط دیگران را می‌گیرد؛ داده‌ها روی دستگاه رمزنگاری نمی‌شوند.
 * رمز با scrypt هش می‌شود و خود رمز هیچ‌جا ذخیره نمی‌شود.
 */
const KDF = { N: 2 ** 12, r: 8, p: 1, dkLen: 32 } as const;
export const MIN_PASSWORD_LENGTH = 4;
export const MIN_USERNAME_LENGTH = 3;

export type AvatarChoice = { type: "preset"; id: string } | { type: "photo"; uri: string };

export interface Profile {
  name: string;
  username: string;
  avatar: AvatarChoice;
  salt?: string;
  hash?: string;
  createdAt: string;
}

export const AVATAR_PRESETS: { id: string; icon: string; color: string }[] = [
  { id: "driver", icon: "account-circle", color: "#2A7570" },
  { id: "man", icon: "face-man", color: "#1E4E8C" },
  { id: "woman", icon: "face-woman", color: "#B3407A" },
  { id: "racer", icon: "racing-helmet", color: "#B3202A" },
  { id: "sport", icon: "car-sports", color: "#D2601F" },
  { id: "wheel", icon: "steering", color: "#5B3FA8" },
  { id: "wrench", icon: "wrench", color: "#4B5D67" },
  { id: "shield", icon: "shield-car", color: "#2E7D4F" },
];

function derive(password: string, salt: Uint8Array): Uint8Array {
  return scrypt(new TextEncoder().encode(password.normalize("NFKC")), salt, KDF);
}

export function hashPassword(password: string, random: (n: number) => Uint8Array): { salt: string; hash: string } {
  const salt = random(16);
  return { salt: bytesToBase64(salt), hash: bytesToBase64(derive(password, salt)) };
}

export function verifyPassword(password: string, salt: string, hash: string): boolean {
  let expected: Uint8Array;
  let actual: Uint8Array;
  try {
    expected = base64ToBytes(hash);
    actual = derive(password, base64ToBytes(salt));
  } catch {
    return false;
  }
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) diff |= expected[i] ^ actual[i];
  return diff === 0;
}

export function normalizeUsername(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase();
}

export function validateProfileFields(input: { name: string; username: string; password?: string; confirm?: string; requirePassword: boolean }): string | null {
  if (!input.name.trim()) return "نام خود را بنویسید.";
  if (normalizeUsername(input.username).length < MIN_USERNAME_LENGTH) return `نام کاربری باید دست‌کم ${MIN_USERNAME_LENGTH} نویسه باشد.`;
  if (/\s/.test(input.username.trim())) return "نام کاربری نباید فاصله داشته باشد.";
  if (input.requirePassword || input.password) {
    if (!input.password || input.password.length < MIN_PASSWORD_LENGTH) return `رمز عبور باید دست‌کم ${MIN_PASSWORD_LENGTH} نویسه باشد.`;
    if (input.password !== input.confirm) return "تکرار رمز عبور با رمز یکسان نیست.";
  }
  return null;
}

export function parseProfile(raw: string | null): Profile | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Profile>;
    if (typeof value.name !== "string" || typeof value.username !== "string") return null;
    const avatar: AvatarChoice = value.avatar && (value.avatar.type === "photo" || value.avatar.type === "preset")
      ? value.avatar : { type: "preset", id: "driver" };
    const hasPassword = typeof value.salt === "string" && typeof value.hash === "string";
    return {
      name: value.name,
      username: value.username,
      avatar,
      salt: hasPassword ? value.salt : undefined,
      hash: hasPassword ? value.hash : undefined,
      createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function greetingFor(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return "شب بخیر";
  if (hour < 12) return "صبح بخیر";
  if (hour < 17) return "ظهر بخیر";
  if (hour < 20) return "عصر بخیر";
  return "شب بخیر";
}
