import { StyleSheet, View } from "react-native";
import { Text } from "./text";

// پلاک شبیه پلاک واقعی است و عمداً در حالت تیره هم روشن می‌ماند.
import { lightPalette as palette } from "@/lib/khodroyar/palette";

function splitPlate(plate: string) {
  const pieces = plate.trim().split(/\s+/).filter(Boolean);
  const countryIndex = pieces.findIndex((piece) => piece === "ایران" || piece.toUpperCase() === "IRAN");
  if (countryIndex >= 0) {
    return {
      main: pieces.slice(0, countryIndex).join(" "),
      region: pieces[countryIndex + 1] ?? "",
    };
  }
  return { main: pieces.join(" "), region: "" };
}

export function IranianPlate({ plate }: { plate?: string }) {
  const normalized = plate?.trim();
  const parts = splitPlate(normalized ?? "");
  return (
    <View
      accessibilityLabel={normalized ? `پلاک ${normalized}` : "پلاک ثبت نشده"}
      style={styles.frame}
    >
      <View style={styles.countrySide}>
        <View style={styles.flag}>
          <View style={styles.flagGreen} />
          <View style={styles.flagWhite} />
          <View style={styles.flagRed} />
        </View>
        <Text style={styles.countryCode}>IR</Text>
      </View>
      <View style={styles.mainSegment}>
        <Text numberOfLines={1} style={[styles.mainText, !normalized && styles.emptyText]}>
          {parts.main || "پلاک ثبت نشده"}
        </Text>
      </View>
      {parts.region ? (
        <View style={styles.regionSegment}>
          <Text style={styles.regionCaption}>ایران</Text>
          <Text style={styles.regionText}>{parts.region}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { minHeight: 34, maxWidth: 220, alignSelf: "flex-start", flexDirection: "row", alignItems: "stretch", borderWidth: 1, borderColor: "#A9B2AE", borderRadius: 6, backgroundColor: "#FFFFFF", overflow: "hidden" },
  countrySide: { width: 29, paddingVertical: 3, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: "#F7F9F7", borderRightWidth: 1, borderRightColor: "#D7DDD9" },
  flag: { width: 13, height: 9, overflow: "hidden", borderWidth: 0.5, borderColor: "#87938F" },
  flagGreen: { flex: 1, backgroundColor: "#23945A" },
  flagWhite: { flex: 1, backgroundColor: "#FFFFFF" },
  flagRed: { flex: 1, backgroundColor: "#D0443E" },
  countryCode: { color: palette.ink, fontSize: 6, fontWeight: "800", writingDirection: "ltr", lineHeight: 7 },
  mainSegment: { minWidth: 76, flex: 1, justifyContent: "center", paddingHorizontal: 8 },
  mainText: { color: palette.ink, fontSize: 13, fontWeight: "800", textAlign: "center", writingDirection: "ltr", fontVariant: ["tabular-nums"] },
  emptyText: { color: palette.muted, fontSize: 10, fontWeight: "600" },
  regionSegment: { width: 36, alignItems: "center", justifyContent: "center", borderLeftWidth: 1, borderLeftColor: "#D7DDD9", backgroundColor: "#F7F9F7" },
  regionCaption: { color: palette.muted, fontSize: 7, lineHeight: 9, writingDirection: "rtl" },
  regionText: { color: palette.ink, fontSize: 11, fontWeight: "800", writingDirection: "ltr", fontVariant: ["tabular-nums"] },
});
