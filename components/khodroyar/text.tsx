import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from "react-native";

/**
 * متن با فونت IBM Plex Sans Arabic (پشتیبان کامل حروف و ارقام فارسی).
 * در اندروید برای هر وزن باید خانوادهٔ فونت جداگانه تعیین شود، پس fontWeight به خانوادهٔ مناسب نگاشته می‌شود.
 * اندازهٔ فونت‌ها کمی کوچک‌تر نمایش داده می‌شود و بزرگ‌شدن فونت سیستم محدود است تا چیدمان نشکند.
 */
export const FONT_REGULAR = "Plex_400Regular";
export const FONT_SCALE = 0.92;
const FAMILY_BY_WEIGHT: Record<string, string> = {
  "100": "Plex_400Regular", "200": "Plex_400Regular", "300": "Plex_400Regular",
  "400": "Plex_400Regular", normal: "Plex_400Regular",
  "500": "Plex_500Medium",
  "600": "Plex_600SemiBold",
  "700": "Plex_700Bold", bold: "Plex_700Bold",
  "800": "Plex_700Bold", "900": "Plex_700Bold",
};

export function fontFamilyFor(weight: TextStyle["fontWeight"]): string {
  return FAMILY_BY_WEIGHT[String(weight ?? "400")] ?? FONT_REGULAR;
}

export function scaledSize(size: number | undefined): number | undefined {
  return size === undefined ? undefined : Math.round(size * FONT_SCALE * 10) / 10;
}

export function Text({ style, ...rest }: TextProps) {
  const flat = StyleSheet.flatten(style) ?? {};
  const { fontWeight, fontSize, lineHeight, ...others } = flat;
  return (
    <RNText
      maxFontSizeMultiplier={1.1}
      {...rest}
      style={[others, { fontFamily: fontFamilyFor(fontWeight), fontSize: scaledSize(fontSize), lineHeight: scaledSize(lineHeight) }]}
    />
  );
}
