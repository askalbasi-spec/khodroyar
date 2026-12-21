import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";

import { darkPalette, lightPalette } from "./palette";
import type { Palette } from "./palette";

export type AppearanceMode = "system" | "light" | "dark";
const KEY = "khodroyar.appearance.v1";

type AppearanceValue = { palette: Palette; scheme: "light" | "dark"; mode: AppearanceMode; setMode: (mode: AppearanceMode) => void };
const AppearanceContext = createContext<AppearanceValue>({ palette: lightPalette, scheme: "light", mode: "system", setMode: () => undefined });

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<AppearanceMode>("system");

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw === "light" || raw === "dark" || raw === "system") setModeState(raw); })
      .catch(() => undefined);
  }, []);

  const setMode = useCallback((next: AppearanceMode) => {
    setModeState(next);
    AsyncStorage.setItem(KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo<AppearanceValue>(() => {
    const scheme = mode === "system" ? (system === "dark" ? "dark" : "light") : mode;
    return { palette: scheme === "dark" ? darkPalette : lightPalette, scheme, mode, setMode };
  }, [mode, system, setMode]);

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function usePalette(): Palette {
  return useContext(AppearanceContext).palette;
}

export function useAppearance(): AppearanceValue {
  return useContext(AppearanceContext);
}
