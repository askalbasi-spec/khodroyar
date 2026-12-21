import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from "react-native";

/**
 * متن با فونت وزیرمتن. در اندروید برای هر وزن باید خانوادهٔ فونت جداگانه تعیین شود،
 * پس fontWeight استایل به خانوادهٔ مناسب نگاشته می‌شود. اگر فونت بارگذاری نشده باشد، فونت سیستم می‌ماند.
 */
export const FONT_REGULAR = "Vazirmatn_400Regular";
const FAMILY_BY_WEIGHT: Record<string, string> = {
  "100": "Vazirmatn_400Regular", "200": "Vazirmatn_400Regular", "300": "Vazirmatn_400Regular",
  "400": "Vazirmatn_400Regular", normal: "Vazirmatn_400Regular",
  "500": "Vazirmatn_500Medium",
  "600": "Vazirmatn_600SemiBold",
  "700": "Vazirmatn_700Bold", bold: "Vazirmatn_700Bold",
  "800": "Vazirmatn_800ExtraBold", "900": "Vazirmatn_800ExtraBold",
};

export function fontFamilyFor(weight: TextStyle["fontWeight"]): string {
  return FAMILY_BY_WEIGHT[String(weight ?? "400")] ?? FONT_REGULAR;
}

export function Text({ style, ...rest }: TextProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  const { fontWeight, ...others } = flat;
  return <RNText {...rest} style={[others, { fontFamily: fontFamilyFor(fontWeight) }]} />;
}
