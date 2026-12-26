import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { PixelRatio, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HapticTab } from "@/components/haptic-tab";
import { AdiveryBannerBar, useBottomBanner } from "@/lib/khodroyar/ads";
import { usePalette } from "@/lib/khodroyar/appearance";
import { usePro } from "@/lib/khodroyar/pro";

type TabIcon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const TABS: { name: string; title: string; icon: TabIcon }[] = [
  { name: "index", title: "خانه", icon: "home-variant-outline" },
  { name: "cars", title: "خودروها", icon: "car-multiple" },
  { name: "records", title: "سوابق", icon: "notebook-outline" },
  { name: "reminders", title: "نگهداری", icon: "wrench-clock" },
  { name: "events", title: "رویدادها", icon: "calendar-star" },
  { name: "reports", title: "گزارش", icon: "chart-box-outline" },
  { name: "settings", title: "بیشتر", icon: "dots-horizontal-circle-outline" },
];

export default function TabLayout() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { adsFree } = usePro();
  const bottomPadding = Platform.OS === "web" ? 10 : Math.max(insets.bottom, 8);
  const tabHeight = 58 + bottomPadding;
  // بنر بالای تب‌بار نشان داده می‌شود؛ فاصله بر حسب پیکسل فیزیکی است.
  useBottomBanner(!adsFree, Math.round(tabHeight * PixelRatio.get()));

  return (
    <View style={{ flex: 1 }}>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.faint,
        tabBarStyle: {
          paddingTop: 6,
          paddingBottom: bottomPadding,
          height: tabHeight,
          backgroundColor: palette.surface,
          borderTopColor: palette.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          elevation: 14,
          shadowColor: "#0B2220",
          shadowOpacity: 0.1,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: -4 },
          flexDirection: "row-reverse",
        },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarAccessibilityLabel: tab.title,
            tabBarLabel: ({ color }) => (
              <Text numberOfLines={1} allowFontScaling={false} style={{ color, fontSize: 11, fontFamily: "Plex_600SemiBold", textAlign: "center", writingDirection: "rtl", marginTop: 1 }}>
                {tab.title}
              </Text>
            ),
            tabBarIcon: ({ color }) => <MaterialCommunityIcons name={tab.icon} size={22} color={typeof color === "string" ? color : palette.accent} />,
          }}
        />
      ))}
    </Tabs>
    {!adsFree ? <AdiveryBannerBar bottom={tabHeight} /> : null}
    </View>
  );
}
