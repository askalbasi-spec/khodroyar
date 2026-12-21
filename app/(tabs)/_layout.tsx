import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { PixelRatio, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HapticTab } from "@/components/haptic-tab";
import { useBottomBanner } from "@/lib/khodroyar/ads";
import { usePalette } from "@/lib/khodroyar/appearance";
import { usePro } from "@/lib/khodroyar/pro";

type TabIcon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

const TABS: { name: string; title: string; icon: TabIcon }[] = [
  { name: "index", title: "خانه", icon: "home-variant-outline" },
  { name: "cars", title: "خودروها", icon: "car-multiple" },
  { name: "records", title: "سوابق", icon: "notebook-outline" },
  { name: "reminders", title: "موعدها", icon: "calendar-clock" },
  { name: "settings", title: "بیشتر", icon: "dots-horizontal-circle-outline" },
];

export default function TabLayout() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { isPro } = usePro();
  const bottomPadding = Platform.OS === "web" ? 10 : Math.max(insets.bottom, 8);
  const tabHeight = 58 + bottomPadding;
  // بنر بالای تب‌بار نشان داده می‌شود؛ فاصله بر حسب پیکسل فیزیکی است.
  useBottomBanner(!isPro, Math.round(tabHeight * PixelRatio.get()));

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.faint,
        tabBarLabelStyle: { fontSize: 11, fontFamily: "Vazirmatn_600SemiBold", textAlign: "center", writingDirection: "rtl", marginTop: 1 },
        tabBarStyle: {
          paddingTop: 6,
          paddingBottom: bottomPadding,
          height: tabHeight,
          backgroundColor: palette.surface,
          borderTopColor: palette.line,
          borderTopWidth: 1,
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
            tabBarIcon: ({ color }) => <MaterialCommunityIcons name={tab.icon} size={22} color={typeof color === "string" ? color : palette.accent} />,
          }}
        />
      ))}
    </Tabs>
  );
}
