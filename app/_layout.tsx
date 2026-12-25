import "@/global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { I18nManager, Platform, View } from "react-native";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import "@/lib/_core/nativewind-pressable";
import { ThemeProvider } from "@/lib/theme-provider";
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import type { EdgeInsets, Metrics, Rect } from "react-native-safe-area-context";

import { trpc, createTRPCClient } from "@/lib/trpc";
import { initManusRuntime, subscribeSafeAreaInsets } from "@/lib/_core/manus-runtime";
import { KhodroyarProvider, useGarageStore } from "@/lib/khodroyar/store";
import { AppearanceProvider, useAppearance } from "@/lib/khodroyar/appearance";
import { ProProvider } from "@/lib/khodroyar/pro";
import { ProfileProvider, useProfile } from "@/lib/khodroyar/profile";
import { LoginScreen, WelcomeScreen } from "@/components/khodroyar/auth";
import { ExitGuard } from "@/components/khodroyar/ExitGuard";
import { NotificationSync } from "@/components/khodroyar/NotificationSync";
import { Notice } from "@/components/khodroyar/ui";

// چینش اپ به‌صورت دستی RTL نوشته شده (row-reverse)؛ RTL خودکار سیستم باعث دوبار وارونه‌شدن می‌شود.
if (Platform.OS !== "web") {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
}
SplashScreen.preventAutoHideAsync().catch(() => undefined);

function AppChrome() {
  const { scheme, palette } = useAppearance();
  const { storageError, dismissStorageError } = useGarageStore();
  const { loaded, profile, skipped, locked } = useProfile();
  if (!loaded) return <View style={{ flex: 1, backgroundColor: palette.paper }} />;
  if (!profile && !skipped) return <><WelcomeScreen /><StatusBar style={scheme === "dark" ? "light" : "dark"} /></>;
  if (profile && locked) return <><LoginScreen /><StatusBar style={scheme === "dark" ? "light" : "dark"} /></>;
  return (
    <View style={{ flex: 1, backgroundColor: palette.paper }}>
      {storageError ? (
        <View accessibilityLiveRegion="assertive" style={{ paddingTop: 36, paddingHorizontal: 12, backgroundColor: palette.paper }}>
          <Notice text="ذخیره‌سازی روی دستگاه ناموفق بود (شاید حافظه پر است). از بخش «بیشتر» پشتیبان بگیرید. برای بستن این پیام لمس کنید." />
          <View onTouchEnd={dismissStorageError} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }} />
        </View>
      ) : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.paper } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="documents" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="report" />
        <Stack.Screen name="store" />
        <Stack.Screen name="oauth/callback" />
      </Stack>
      <NotificationSync />
      <ExitGuard />
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
    </View>
  );
}

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

const DEFAULT_WEB_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
const DEFAULT_WEB_FRAME: Rect = { x: 0, y: 0, width: 0, height: 0 };

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Plex_400Regular: require("../assets/fonts/IBMPlexSansArabic-Regular.ttf"),
    Plex_500Medium: require("../assets/fonts/IBMPlexSansArabic-Medium.ttf"),
    Plex_600SemiBold: require("../assets/fonts/IBMPlexSansArabic-SemiBold.ttf"),
    Plex_700Bold: require("../assets/fonts/IBMPlexSansArabic-Bold.ttf"),
  });
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, fontError]);

  const initialInsets = initialWindowMetrics?.insets ?? DEFAULT_WEB_INSETS;
  const initialFrame = initialWindowMetrics?.frame ?? DEFAULT_WEB_FRAME;

  const [insets, setInsets] = useState<EdgeInsets>(initialInsets);
  const [frame, setFrame] = useState<Rect>(initialFrame);

  // Initialize Manus runtime for cookie injection from parent container
  useEffect(() => {
    initManusRuntime();
  }, []);

  const handleSafeAreaUpdate = useCallback((metrics: Metrics) => {
    setInsets(metrics.insets);
    setFrame(metrics.frame);
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const unsubscribe = subscribeSafeAreaInsets(handleSafeAreaUpdate);
    return () => unsubscribe();
  }, [handleSafeAreaUpdate]);

  // Create clients once and reuse them
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Disable automatic refetching on window focus for mobile
            refetchOnWindowFocus: false,
            // Retry failed requests once
            retry: 1,
          },
        },
      }),
  );
  const [trpcClient] = useState(() => createTRPCClient());

  // Ensure minimum 8px padding for top and bottom on mobile
  const providerInitialMetrics = useMemo(() => {
    const metrics = initialWindowMetrics ?? { insets: initialInsets, frame: initialFrame };
    return {
      ...metrics,
      insets: {
        ...metrics.insets,
        top: Math.max(metrics.insets.top, 16),
        bottom: Math.max(metrics.insets.bottom, 12),
      },
    };
  }, [initialInsets, initialFrame]);

  const content = (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <trpc.Provider client={trpcClient} queryClient={queryClient}>
        <QueryClientProvider client={queryClient}>
          <ProProvider>
            <AppearanceProvider>
              <ProfileProvider>
                <KhodroyarProvider>
                  <AppChrome />
                </KhodroyarProvider>
              </ProfileProvider>
            </AppearanceProvider>
          </ProProvider>
        </QueryClientProvider>
      </trpc.Provider>
    </GestureHandlerRootView>
  );

  if (!fontsLoaded && !fontError) return null;

  const shouldOverrideSafeArea = Platform.OS === "web";

  if (shouldOverrideSafeArea) {
    return (
      <ThemeProvider>
        <SafeAreaProvider initialMetrics={providerInitialMetrics}>
          <SafeAreaFrameContext.Provider value={frame}>
            <SafeAreaInsetsContext.Provider value={insets}>
              {content}
            </SafeAreaInsetsContext.Provider>
          </SafeAreaFrameContext.Provider>
        </SafeAreaProvider>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <SafeAreaProvider initialMetrics={providerInitialMetrics}>{content}</SafeAreaProvider>
    </ThemeProvider>
  );
}
