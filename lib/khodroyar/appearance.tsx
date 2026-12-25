import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";

import { usePro } from "./pro";
import { buildPalette, getTheme, resolveThemeId } from "./palette";
import type { Palette, ThemeId } from "./palette";

export type AppearanceMode = "system" | "light" | "dark";
const KEY = "khodroyar.appearance.v1";
const THEME_KEY = "khodroyar.theme.v1";

type AppearanceValue = {
  palette: Palette;
  scheme: "light" | "dark";
  mode: AppearanceMode;
  setMode: (mode: AppearanceMode) => void;
  /** تم انتخاب‌شده (حتی اگر پرو باشد و اشتراک فعال نباشد) */
  themeId: ThemeId;
  /** تم اعمال‌شده */
  activeThemeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
};
const AppearanceContext = createContext<AppearanceValue>({
  palette: buildPalette("classic", "light"), scheme: "light", mode: "system", setMode: () => undefined,
  themeId: "classic", activeThemeId: "classic", setThemeId: () => undefined,
});

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const { themesUnlocked } = usePro();
  const [mode, setModeState] = useState<AppearanceMode>("system");
  const [themeId, setThemeState] = useState<ThemeId>("classic");

  useEffect(() => {
    AsyncStorage.multiGet([KEY, THEME_KEY])
      .then(([[, rawMode], [, rawTheme]]) => {
        if (rawMode === "light" || rawMode === "dark" || rawMode === "system") setModeState(rawMode);
        if (rawTheme) setThemeState(getTheme(rawTheme).id);
      })
      .catch(() => undefined);
  }, []);

  const setMode = useCallback((next: AppearanceMode) => {
    setModeState(next);
    AsyncStorage.setItem(KEY, next).catch(() => undefined);
  }, []);
  const setThemeId = useCallback((next: ThemeId) => {
    setThemeState(next);
    AsyncStorage.setItem(THEME_KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo<AppearanceValue>(() => {
    const scheme = mode === "system" ? (system === "dark" ? "dark" : "light") : mode;
    const activeThemeId = resolveThemeId(themeId, themesUnlocked);
    return { palette: buildPalette(activeThemeId, scheme), scheme, mode, setMode, themeId, activeThemeId, setThemeId };
  }, [mode, system, setMode, themeId, themesUnlocked, setThemeId]);

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function usePalette(): Palette {
  return useContext(AppearanceContext).palette;
}

export function useAppearance(): AppearanceValue {
  return useContext(AppearanceContext);
}
