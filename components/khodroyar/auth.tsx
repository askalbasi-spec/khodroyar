import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AppButton, AppIcon, ChipRow, ConfirmSheet, Notice, TextField, type KhodroyarIconName } from "./ui";
import { Text } from "./text";
import { usePalette } from "@/lib/khodroyar/appearance";
import { pickAvatarPhoto } from "@/lib/khodroyar/files";
import type { Palette } from "@/lib/khodroyar/palette";
import { AVATAR_PRESETS, validateProfileFields } from "@/lib/khodroyar/profile-logic";
import type { AvatarChoice } from "@/lib/khodroyar/profile-logic";
import { useProfile } from "@/lib/khodroyar/profile";
import { useGarageStore } from "@/lib/khodroyar/store";

export function Avatar({ avatar, size = 44 }: { avatar: AvatarChoice; size?: number }) {
  const palette = usePalette();
  if (avatar.type === "photo") {
    return <Image source={{ uri: avatar.uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: palette.track }} contentFit="cover" accessibilityLabel="تصویر کاربر" />;
  }
  const preset = AVATAR_PRESETS.find((item) => item.id === avatar.id) ?? AVATAR_PRESETS[0];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: preset.color, alignItems: "center", justifyContent: "center" }}>
      <AppIcon name={preset.icon as KhodroyarIconName} size={size * 0.56} color="#FFFFFF" />
    </View>
  );
}

export function AvatarPicker({ value, onChange }: { value: AvatarChoice; onChange: (next: AvatarChoice) => void }) {
  const palette = usePalette();
  const [error, setError] = useState("");
  const choosePhoto = async () => {
    setError("");
    try {
      const uri = await pickAvatarPhoto(value.type === "photo" ? value.uri : undefined);
      if (uri) onChange({ type: "photo", uri });
    } catch (e) {
      setError(e instanceof Error ? e.message : "انتخاب تصویر انجام نشد.");
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ alignItems: "center" }}><Avatar avatar={value} size={84} /></View>
      <ChipRow>
        {AVATAR_PRESETS.map((item) => {
          const selected = value.type === "preset" && value.id === item.id;
          return (
            <Pressable key={item.id} accessibilityRole="button" accessibilityLabel="انتخاب آواتار" accessibilityState={{ selected }}
              onPress={() => onChange({ type: "preset", id: item.id })}
              style={{ borderRadius: 24, padding: 3, borderWidth: 2, borderColor: selected ? palette.accent : "transparent" }}>
              <Avatar avatar={{ type: "preset", id: item.id }} size={40} />
            </Pressable>
          );
        })}
      </ChipRow>
      <AppButton label="انتخاب عکس از گوشی" icon="image-outline" tone="soft" compact onPress={() => void choosePhoto()} />
      {error ? <Text style={{ color: palette.coral, fontSize: 12, textAlign: "right", writingDirection: "rtl" }}>{error}</Text> : null}
    </View>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  return (
    <SafeAreaView style={styles.frame}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.logo}><AppIcon name="car-sports" size={44} color={palette.onPetrol} /></View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** نخستین اجرا: ساخت حساب (نام، نام کاربری، رمز، آواتار). */
export function WelcomeScreen() {
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { createProfile, skipSetup } = useProfile();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [avatar, setAvatar] = useState<AvatarChoice>({ type: "preset", id: "driver" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const problem = validateProfileFields({ name, username, password, confirm, requirePassword: true });
    if (problem) return setError(problem);
    setError(""); setBusy(true);
    try { await createProfile({ name, username, password, avatar }); } finally { setBusy(false); }
  };

  return (
    <Frame>
      <Text style={styles.title}>به خودرویار خوش آمدید</Text>
      <Text style={styles.subtitle}>یک حساب محلی بسازید تا اپ فقط با رمز شما باز شود. اطلاعات روی همین گوشی می‌ماند و جایی فرستاده نمی‌شود.</Text>
      <AvatarPicker value={avatar} onChange={setAvatar} />
      <TextField label="نام شما" value={name} onChangeText={setName} placeholder="مثلاً علی" maxLength={30} />
      <TextField label="نام کاربری" value={username} onChangeText={setUsername} placeholder="مثلاً ali1370" autoCapitalize="none" maxLength={24} />
      <TextField label="رمز عبور" value={password} onChangeText={setPassword} placeholder="دست‌کم ۴ نویسه" autoCapitalize="none" secureTextEntry />
      <TextField label="تکرار رمز عبور" value={confirm} onChangeText={setConfirm} placeholder="رمز را دوباره بنویسید" autoCapitalize="none" secureTextEntry />
      {error ? <Notice text={error} /> : null}
      <AppButton label={busy ? "در حال ساخت حساب…" : "ساخت حساب و شروع"} icon="check" disabled={busy} onPress={() => void submit()} />
      <AppButton label="فعلاً بدون حساب ادامه می‌دهم" tone="outline" compact onPress={skipSetup} />
      <Text style={styles.hint}>رمز قابل بازیابی نیست؛ آن را فراموش نکنید. اگر فراموش شد، تنها راه، پاک‌کردن حساب و اطلاعات است (پشتیبان‌گیری را فراموش نکنید).</Text>
    </Frame>
  );
}

/** ورود با نام کاربری و رمز. */
export function LoginScreen() {
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { profile, login, resetProfile } = useProfile();
  const { replaceData } = useGarageStore();
  const [username, setUsername] = useState(profile?.username ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  if (!profile) return null;

  const submit = async () => {
    if (!password) return setError("رمز عبور را وارد کنید.");
    setError(""); setBusy(true);
    try {
      const ok = await login(username, password);
      if (!ok) { setError("نام کاربری یا رمز عبور درست نیست."); setPassword(""); }
    } finally { setBusy(false); }
  };

  const wipe = () => {
    replaceData({ schemaVersion: 3, vehicles: [], entries: [], reminders: [], documents: [], tombstones: {} });
    resetProfile();
    setForgot(false);
  };

  return (
    <Frame>
      <View style={{ alignItems: "center", gap: 8 }}>
        <Avatar avatar={profile.avatar} size={84} />
        <Text style={styles.title}>سلام {profile.name}</Text>
        <Text style={styles.subtitle}>برای ورود، نام کاربری و رمز عبور خود را وارد کنید.</Text>
      </View>
      <TextField label="نام کاربری" value={username} onChangeText={setUsername} autoCapitalize="none" />
      <TextField label="رمز عبور" value={password} onChangeText={setPassword} autoCapitalize="none" secureTextEntry />
      {error ? <Notice text={error} /> : null}
      <AppButton label={busy ? "در حال بررسی…" : "ورود"} icon="login" disabled={busy} onPress={() => void submit()} />
      <AppButton label="رمز را فراموش کرده‌ام" tone="outline" compact onPress={() => setForgot(true)} />
      <ConfirmSheet visible={forgot} title="پاک‌کردن حساب و اطلاعات؟"
        message="رمز قابل بازیابی نیست. برای ادامه باید حساب و همهٔ اطلاعات خودروها، سوابق و موعدهای این گوشی پاک شود. اگر قبلاً پشتیبان گرفته‌اید می‌توانید بعداً بازیابی کنید."
        confirmLabel="پاک شود و از نو شروع کنم" onCancel={() => setForgot(false)} onConfirm={wipe} />
    </Frame>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  frame: { flex: 1, backgroundColor: palette.paper },
  content: { padding: 22, gap: 14, maxWidth: 520, width: "100%", alignSelf: "center" },
  logo: { alignSelf: "center", width: 84, height: 84, borderRadius: 28, backgroundColor: palette.petrol, alignItems: "center", justifyContent: "center", marginTop: 12 },
  title: { color: palette.ink, fontSize: 22, fontWeight: "800", textAlign: "center", writingDirection: "rtl" },
  subtitle: { color: palette.muted, fontSize: 13, lineHeight: 21, textAlign: "center", writingDirection: "rtl" },
  hint: { color: palette.muted, fontSize: 11, lineHeight: 18, textAlign: "right", writingDirection: "rtl" },
});
