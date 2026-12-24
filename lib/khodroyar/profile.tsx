import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import { hashPassword, normalizeUsername, parseProfile, verifyPassword } from "./profile-logic";
import type { AvatarChoice, Profile } from "./profile-logic";

const KEY = "khodroyar.profile.v1";
const SKIP_KEY = "khodroyar.profile-skipped.v1";
/** اگر اپ بیش از این مدت در پس‌زمینه بماند و رمز دارد، دوباره قفل می‌شود. */
const RELOCK_AFTER_MS = 60_000;

function randomBytes(length: number): Uint8Array {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Crypto = require("expo-crypto") as typeof import("expo-crypto");
  return Crypto.getRandomBytes(length);
}

/** هش scrypt همگام و سنگین است؛ یک فریم فرصت می‌دهیم تا نشانگر انتظار دیده شود. */
const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 30));

type ProfileStore = {
  loaded: boolean;
  profile: Profile | null;
  /** کاربر مرحلهٔ ساخت حساب را رد کرده است */
  skipped: boolean;
  locked: boolean;
  createProfile: (input: { name: string; username: string; password?: string; avatar: AvatarChoice }) => Promise<void>;
  skipSetup: () => void;
  login: (username: string, password: string) => Promise<boolean>;
  lock: () => void;
  updateProfile: (patch: { name?: string; username?: string; avatar?: AvatarChoice }) => void;
  setPassword: (password: string | null) => Promise<void>;
  checkPassword: (password: string) => Promise<boolean>;
  /** حساب را کاملاً پاک می‌کند (برای فراموشی رمز؛ پاک‌کردن داده‌ها را فراخوان انجام می‌دهد). */
  resetProfile: () => void;
};

const ProfileContext = createContext<ProfileStore | null>(null);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [skipped, setSkipped] = useState(false);
  const [locked, setLocked] = useState(false);
  const profileRef = useRef<Profile | null>(null);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(SKIP_KEY)]).then(([raw, skip]) => {
      const parsed = parseProfile(raw);
      profileRef.current = parsed;
      setProfile(parsed);
      setSkipped(skip === "1");
      setLocked(Boolean(parsed?.hash));
    }).catch(() => undefined).finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let leftAt = 0;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") leftAt = Date.now();
      else if (state === "active" && leftAt && Date.now() - leftAt > RELOCK_AFTER_MS && profileRef.current?.hash) setLocked(true);
    });
    return () => sub.remove();
  }, []);

  const save = useCallback((next: Profile | null) => {
    profileRef.current = next;
    setProfile(next);
    if (next) AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
    else AsyncStorage.removeItem(KEY).catch(() => undefined);
  }, []);

  const createProfile = useCallback(async (input: { name: string; username: string; password?: string; avatar: AvatarChoice }) => {
    let secret: { salt: string; hash: string } | undefined;
    if (input.password) {
      await nextFrame();
      secret = hashPassword(input.password, randomBytes);
    }
    save({ name: input.name.trim(), username: normalizeUsername(input.username), avatar: input.avatar, salt: secret?.salt, hash: secret?.hash, createdAt: new Date().toISOString() });
    setLocked(false);
  }, [save]);

  const skipSetup = useCallback(() => {
    setSkipped(true);
    AsyncStorage.setItem(SKIP_KEY, "1").catch(() => undefined);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const current = profileRef.current;
    if (!current?.hash || !current.salt) { setLocked(false); return true; }
    await nextFrame();
    const ok = normalizeUsername(username) === current.username && verifyPassword(password, current.salt, current.hash);
    if (ok) setLocked(false);
    return ok;
  }, []);

  const lock = useCallback(() => { if (profileRef.current?.hash) setLocked(true); }, []);

  const updateProfile = useCallback((patch: { name?: string; username?: string; avatar?: AvatarChoice }) => {
    const current = profileRef.current;
    if (!current) return;
    save({
      ...current,
      name: patch.name !== undefined ? patch.name.trim() : current.name,
      username: patch.username !== undefined ? normalizeUsername(patch.username) : current.username,
      avatar: patch.avatar ?? current.avatar,
    });
  }, [save]);

  const setPassword = useCallback(async (password: string | null) => {
    const current = profileRef.current;
    if (!current) return;
    if (password === null) { save({ ...current, salt: undefined, hash: undefined }); return; }
    await nextFrame();
    const secret = hashPassword(password, randomBytes);
    save({ ...current, ...secret });
  }, [save]);

  const checkPassword = useCallback(async (password: string) => {
    const current = profileRef.current;
    if (!current?.hash || !current.salt) return true;
    await nextFrame();
    return verifyPassword(password, current.salt, current.hash);
  }, []);

  const resetProfile = useCallback(() => {
    save(null);
    setSkipped(false);
    setLocked(false);
    AsyncStorage.removeItem(SKIP_KEY).catch(() => undefined);
  }, [save]);

  const value = useMemo<ProfileStore>(() => ({ loaded, profile, skipped, locked, createProfile, skipSetup, login, lock, updateProfile, setPassword, checkPassword, resetProfile }),
    [loaded, profile, skipped, locked, createProfile, skipSetup, login, lock, updateProfile, setPassword, checkPassword, resetProfile]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileStore {
  const store = useContext(ProfileContext);
  if (!store) throw new Error("useProfile must be used inside ProfileProvider");
  return store;
}
