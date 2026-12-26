import { MaterialCommunityIcons } from "@expo/vector-icons";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren, type ReactNode, useMemo } from "react";
import { Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View, type ScrollViewProps, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { FONT_REGULAR, Text, scaledSize } from "./text";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";

import { usePalette } from "@/lib/khodroyar/appearance";
import { usePro } from "@/lib/khodroyar/pro";
import type { Palette } from "@/lib/khodroyar/palette";

export { usePalette };

export type KhodroyarIconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

export function AppIcon({
  name,
  size = 22,
  color,
}: {
  name: KhodroyarIconName;
  size?: number;
  color?: string;
}) {
  const palette = usePalette();
  return <MaterialCommunityIcons name={name} size={size} color={color ?? palette.accent} />;
}

/** ارتفاع کیبورد؛ در اندروید لبه‌به‌لبه (edge-to-edge) سیستم خودش پنجره را کوچک نمی‌کند، پس دستی جبران می‌کنیم. */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (event) => setHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return height;
}

type ScrollInstance = React.ElementRef<typeof ScrollView>;
type ViewInstance = React.ElementRef<typeof View>;
const FieldScrollContext = createContext<((field: ViewInstance | null) => void) | null>(null);

/** ScrollView که با باز شدن کیبورد فضای خالی اضافه می‌کند و فیلد فوکوس‌شده را بالای کیبورد می‌آورد. */
export function KeyboardAwareScroll({ children, contentContainerStyle, bottomInset = 0, ...rest }: ScrollViewProps & { bottomInset?: number }) {
  const ref = useRef<ScrollInstance>(null);
  const keyboard = useKeyboardHeight();
  const scrollToField = useCallback((field: ViewInstance | null) => {
    if (!field) return;
    setTimeout(() => {
      const inner = ref.current?.getInnerViewRef?.();
      if (!inner) return;
      field.measureLayout(inner as never, (_x: number, y: number) => ref.current?.scrollTo({ y: Math.max(0, y - 130), animated: true }), () => undefined);
    }, 300);
  }, []);
  return (
    <FieldScrollContext.Provider value={scrollToField}>
      <ScrollView
        ref={ref}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        {...rest}
        contentContainerStyle={[contentContainerStyle, keyboard > 0 && { paddingBottom: keyboard + bottomInset + 24 }]}
      >
        {children}
      </ScrollView>
    </FieldScrollContext.Provider>
  );
}

export type SceneName = "home" | "cars" | "records" | "maintenance" | "events" | "settings";

const SCENES: Record<SceneName, number> = {
  home: require("../../assets/scenes/home.webp"),
  cars: require("../../assets/scenes/cars.webp"),
  records: require("../../assets/scenes/records.webp"),
  maintenance: require("../../assets/scenes/maintenance.webp"),
  events: require("../../assets/scenes/events.webp"),
  settings: require("../../assets/scenes/settings.webp"),
};

/** پس‌زمینه‌های رایگان؛ بقیه با پرو یا بستهٔ تم باز می‌شوند. */
export const FREE_SCENES: SceneName[] = ["home", "settings"];

const isDarkColor = (hex: string) => {
  const m = /^#([0-9a-f]{6})/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) < 110;
};

export function ScreenShell({ children, scene = "home" }: PropsWithChildren<{ scene?: SceneName }>) {
  const styles = useStyles();
  const palette = usePalette();
  const dark = isDarkColor(palette.paper);
  const { themesUnlocked } = usePro();
  const shown: SceneName = themesUnlocked || FREE_SCENES.includes(scene) ? scene : "home";
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={styles.backdropLayer}>
        <Image source={SCENES[shown]} style={{ flex: 1 }} contentFit="cover" contentPosition="center" transition={0} />
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: palette.paper, opacity: dark ? 0.78 : 0.5 }} />
        {palette.colorful ? (
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: palette.petrol, opacity: dark ? 0.06 : 0.05 }} />
        ) : null}
      </View>
      <KeyboardAwareScroll contentContainerStyle={styles.screenContent} stickyHeaderIndices={[0]}>
        {children}
      </KeyboardAwareScroll>
    </SafeAreaView>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  trailing,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.pageHeader}>
      <View style={styles.pageHeaderText}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.pageTitle}>{title}</Text>
        {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );
}

export function SectionHeading({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" style={styles.textAction}>
          <Text style={styles.textActionLabel}>{actionLabel}</Text>
          <AppIcon name="chevron-left" size={16} color={palette.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Card({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const styles = useStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

export function AppButton({
  label,
  onPress,
  icon,
  tone = "primary",
  disabled = false,
  compact = false,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: KhodroyarIconName;
  tone?: "primary" | "soft" | "outline" | "danger" | "light";
  disabled?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const buttonStyle = {
    primary: styles.buttonPrimary,
    soft: styles.buttonSoft,
    outline: styles.buttonOutline,
    danger: styles.buttonDanger,
    light: styles.buttonLight,
  }[tone];
  const textStyle = {
    primary: styles.buttonPrimaryText,
    soft: styles.buttonSoftText,
    outline: styles.buttonOutlineText,
    danger: styles.buttonDangerText,
    light: styles.buttonLightText,
  }[tone];
  const iconColor = {
    primary: palette.onPetrol,
    soft: palette.accent,
    outline: palette.accent,
    danger: palette.coral,
    light: palette.accent,
  }[tone];

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        buttonStyle,
        style,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {icon ? <AppIcon name={icon} size={compact ? 17 : 19} color={iconColor} /> : null}
      <Text style={[styles.buttonText, compact && styles.buttonTextCompact, textStyle]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  tone = "soft",
}: {
  icon: KhodroyarIconName;
  onPress: () => void;
  label: string;
  tone?: "soft" | "light" | "danger";
}) {
  const palette = usePalette();
  const styles = useStyles();
  const background = tone === "danger" ? palette.coralSoft : tone === "light" ? palette.surface : palette.greenSoft;
  const color = tone === "danger" ? palette.coral : palette.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: background }, pressed && styles.pressed]}
    >
      <AppIcon name={icon} size={19} color={color} />
    </Pressable>
  );
}

export function ChoiceChip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: KhodroyarIconName;
}) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
    >
      {icon ? <AppIcon name={icon} size={16} color={selected ? palette.onPetrol : palette.muted} /> : null}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: PropsWithChildren) {
  const styles = useStyles();
  return <View style={styles.chipRow}>{children}</View>;
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  helperText,
  autoCapitalize,
  maxLength,
  secureTextEntry,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: TextInputProps["keyboardType"];
  multiline?: boolean;
  helperText?: string;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  maxLength?: number;
  secureTextEntry?: boolean;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  const wrapRef = useRef<ViewInstance>(null);
  const scrollToField = useContext(FieldScrollContext);
  const isNumericInput = keyboardType === "number-pad" || keyboardType === "numeric" || keyboardType === "decimal-pad";
  return (
    <View ref={wrapRef} collapsable={false} style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.faint}
        keyboardType={keyboardType}
        multiline={multiline}
        maxLength={maxLength}
        autoCapitalize={autoCapitalize}
        secureTextEntry={secureTextEntry}
        autoCorrect={secureTextEntry ? false : undefined}
        onFocus={() => { setFocused(true); scrollToField?.(wrapRef.current); }}
        onBlur={() => setFocused(false)}
        textAlign="right"
        style={[styles.input, multiline && styles.inputMultiline, isNumericInput && styles.inputNumeric, focused && styles.inputFocused]}
      />
      {helperText ? <Text style={styles.fieldHelper}>{helperText}</Text> : null}
    </View>
  );
}

export function Sheet({
  visible,
  title,
  subtitle,
  onClose,
  children,
}: PropsWithChildren<{
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
}>) {
  const styles = useStyles();
  const keyboard = useKeyboardHeight();
  const { height } = useWindowDimensions();
  const maxHeight = Math.max(260, height - keyboard - 48);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={[styles.modalBackdrop, { paddingBottom: keyboard }]}>
        <View style={styles.sheetKeyboard}>
          <View style={[styles.sheet, { maxHeight }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.sheetHeaderText}>
                <Text style={styles.sheetTitle}>{title}</Text>
                {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
              </View>
              <IconButton icon="close" label="بستن" onPress={onClose} tone="light" />
            </View>
            <KeyboardAwareScroll contentContainerStyle={styles.sheetContent} style={{ flexShrink: 1 }}>
              {children}
            </KeyboardAwareScroll>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel = "حذف شود",
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const styles = useStyles();
  return (
    <Sheet visible={visible} title={title} onClose={onCancel}>
      <Text style={styles.confirmMessage}>{message}</Text>
      <View style={styles.buttonRow}>
        <AppButton label="انصراف" tone="outline" onPress={onCancel} style={styles.flexButton} />
        <AppButton label={confirmLabel} tone="danger" onPress={onConfirm} style={styles.flexButton} />
      </View>
    </Sheet>
  );
}

export function StatusBadge({ label, tone = "neutral" }: { label: string; tone?: "neutral" | "soon" | "overdue" | "done" }) {
  const styles = useStyles();
  const style = tone === "overdue" ? styles.badgeOverdue : tone === "soon" ? styles.badgeSoon : tone === "done" ? styles.badgeDone : styles.badgeNeutral;
  const textStyle = tone === "overdue" ? styles.badgeTextOverdue : tone === "soon" ? styles.badgeTextSoon : tone === "done" ? styles.badgeTextDone : styles.badgeTextNeutral;
  return (
    <View style={[styles.badge, style]}>
      <Text style={[styles.badgeText, textStyle]}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  icon = "car-outline",
  title,
  message,
  action,
}: {
  icon?: KhodroyarIconName;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}><AppIcon name={icon} size={28} color={palette.accent} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMessage}>{message}</Text>
      {action}
    </View>
  );
}

export function Notice({ text, tone = "info" }: { text: string; tone?: "info" | "success" }) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View style={[styles.notice, tone === "success" && styles.noticeSuccess]}>
      <AppIcon name={tone === "success" ? "check-circle-outline" : "information-outline"} size={18} color={tone === "success" ? palette.accent : palette.amber} />
      <Text style={styles.noticeText}>{text}</Text>
    </View>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.paper },
  blob: { position: "absolute", borderRadius: 999 },
  backdropLayer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" },
  backdropBottom: { position: "absolute", bottom: 60, left: -70, transform: [{ rotate: "-8deg" }] },
  backdropTop: { position: "absolute", top: 120, right: -30, transform: [{ rotate: "12deg" }] },
  screenContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 28, gap: 18 },
  pageHeader: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 14, marginBottom: 2, paddingVertical: 5, backgroundColor: palette.paper, zIndex: 2 },
  pageHeaderText: { flex: 1, alignItems: "center" },
  eyebrow: { color: palette.muted, fontSize: 12, fontWeight: "600", marginBottom: 5, textAlign: "center", writingDirection: "rtl" },
  pageTitle: { color: palette.ink, fontSize: 25, lineHeight: 34, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  pageSubtitle: { color: palette.muted, fontSize: 13, lineHeight: 21, marginTop: 4, textAlign: "center", writingDirection: "rtl" },
  sectionHeading: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", minHeight: 28 },
  sectionTitle: { color: palette.ink, fontSize: 17, fontWeight: "700", flex: 1, textAlign: "center", writingDirection: "rtl" },
  textAction: { flexDirection: "row-reverse", alignItems: "center", gap: 2, paddingVertical: 4 },
  textActionLabel: { color: palette.accent, fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  card: { backgroundColor: palette.surface.length === 7 ? palette.surface + "EB" : palette.surface, borderColor: palette.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 24, padding: 16, gap: 12, shadowColor: "#0B2220", shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  button: { minHeight: 50, borderRadius: 18, paddingHorizontal: 16, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonCompact: { minHeight: 39, borderRadius: 13, paddingHorizontal: 13 },
  buttonPrimary: { backgroundColor: palette.petrol, shadowColor: palette.petrol, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  buttonSoft: { backgroundColor: palette.greenSoft },
  buttonOutline: { backgroundColor: palette.surface, borderColor: palette.line, borderWidth: 1 },
  buttonDanger: { backgroundColor: palette.coralSoft },
  buttonLight: { backgroundColor: palette.surface },
  buttonText: { fontSize: 14, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  buttonTextCompact: { fontSize: 12 },
  buttonPrimaryText: { color: palette.onPetrol },
  buttonSoftText: { color: palette.accent },
  buttonOutlineText: { color: palette.ink },
  buttonDangerText: { color: palette.coral },
  buttonLightText: { color: palette.accent },
  pressed: { opacity: 0.76, transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.48 },
  iconButton: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  chipRow: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  chipSelected: { backgroundColor: palette.petrol, borderColor: palette.petrol },
  chipText: { color: palette.muted, fontSize: 12, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  chipTextSelected: { color: palette.onPetrol },
  fieldWrap: { gap: 7 },
  fieldLabel: { color: palette.ink, fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  input: { fontFamily: FONT_REGULAR, minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.inputBg, paddingHorizontal: 13, paddingVertical: 10, color: palette.ink, fontSize: scaledSize(14), textAlign: "right", writingDirection: "rtl" },
  inputNumeric: { writingDirection: "ltr", fontVariant: ["tabular-nums"] },
  inputFocused: { borderColor: palette.petrol, backgroundColor: palette.surface },
  inputMultiline: { minHeight: 90, textAlignVertical: "top" },
  fieldHelper: { color: palette.muted, fontSize: 11, lineHeight: 17, textAlign: "right", writingDirection: "rtl" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(13, 31, 30, 0.38)", justifyContent: "flex-end", alignItems: "center" },
  sheetKeyboard: { width: "100%", maxWidth: 560, justifyContent: "flex-end" },
  sheet: { backgroundColor: palette.paper, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 10, paddingHorizontal: 20, paddingBottom: 20 },
  sheetHandle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: palette.handle, marginBottom: 16 },
  sheetHeader: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 14, marginBottom: 14 },
  sheetHeaderText: { flex: 1, alignItems: "center" },
  sheetTitle: { color: palette.ink, fontSize: 20, fontWeight: "800", textAlign: "center", writingDirection: "rtl" },
  sheetSubtitle: { color: palette.muted, fontSize: 12, marginTop: 4, textAlign: "center", writingDirection: "rtl" },
  sheetContent: { paddingBottom: 14, gap: 14 },
  confirmMessage: { color: palette.muted, fontSize: 14, lineHeight: 23, textAlign: "right", writingDirection: "rtl", marginBottom: 8 },
  buttonRow: { flexDirection: "row-reverse", gap: 9, marginTop: 6 },
  flexButton: { flex: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, alignSelf: "flex-start" },
  badgeOverdue: { backgroundColor: palette.coralSoft },
  badgeSoon: { backgroundColor: palette.amberSoft },
  badgeDone: { backgroundColor: palette.greenSoft },
  badgeNeutral: { backgroundColor: palette.track },
  badgeText: { fontSize: 11, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  badgeTextOverdue: { color: palette.coral },
  badgeTextSoon: { color: palette.amberInk },
  badgeTextDone: { color: palette.accent },
  badgeTextNeutral: { color: palette.muted },
  emptyState: { alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 30, paddingHorizontal: 20, backgroundColor: palette.surface, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.line },
  emptyIcon: { width: 58, height: 58, borderRadius: 21, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  emptyTitle: { color: palette.ink, fontSize: 16, fontWeight: "800", textAlign: "center", writingDirection: "rtl" },
  emptyMessage: { color: palette.muted, fontSize: 13, lineHeight: 21, textAlign: "center", writingDirection: "rtl" },
  notice: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 9, backgroundColor: palette.amberSoft, padding: 12, borderRadius: 15 },
  noticeSuccess: { backgroundColor: palette.greenSoft },
  noticeText: { flex: 1, color: palette.ink, fontSize: 12, lineHeight: 19, textAlign: "center", writingDirection: "rtl" },
});


function useStyles() {
  const palette = usePalette();
  return useMemo(() => createStyles(palette), [palette]);
}
