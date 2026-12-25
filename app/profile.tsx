import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Avatar, AvatarPicker } from "@/components/khodroyar/auth";
import { Text } from "@/components/khodroyar/text";
import { AppButton, Card, ConfirmSheet, IconButton, Notice, ScreenShell, SectionHeading, TextField, usePalette } from "@/components/khodroyar/ui";
import { MIN_PASSWORD_LENGTH, validateProfileFields } from "@/lib/khodroyar/profile-logic";
import type { AvatarChoice } from "@/lib/khodroyar/profile-logic";
import { useProfile } from "@/lib/khodroyar/profile";

export default function ProfileScreen() {
  const palette = usePalette();
  const router = useRouter();
  const { profile, updateProfile, setPassword, checkPassword, lock, resetProfile } = useProfile();
  const [name, setName] = useState(profile?.name ?? "");
  const [username, setUsername] = useState(profile?.username ?? "");
  const [avatar, setAvatar] = useState<AvatarChoice>(profile?.avatar ?? { type: "preset", id: "driver" });
  const [message, setMessage] = useState("");
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passMessage, setPassMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const hasPassword = Boolean(profile?.hash);

  if (!profile) {
    return (
      <ScreenShell scene="settings">
        <View style={styles.top}><IconButton icon="arrow-right" label="بازگشت" onPress={() => router.back()} /><Text style={[styles.title, { color: palette.ink }]}>حساب کاربری</Text></View>
        <Notice text="هنوز حسابی نساخته‌اید. برنامه را ببندید و دوباره باز کنید تا صفحهٔ ساخت حساب نمایش داده شود، یا از «حذف حساب» در صورت وجود استفاده کنید." />
      </ScreenShell>
    );
  }

  const saveInfo = () => {
    const problem = validateProfileFields({ name, username, requirePassword: false });
    if (problem) return setMessage(problem);
    updateProfile({ name, username, avatar });
    setMessage("اطلاعات ذخیره شد.");
  };

  const savePassword = async () => {
    setPassMessage("");
    if (hasPassword && !(await checkPassword(oldPass))) return setPassMessage("رمز فعلی درست نیست.");
    if (newPass.length < MIN_PASSWORD_LENGTH) return setPassMessage(`رمز جدید باید دست‌کم ${MIN_PASSWORD_LENGTH} نویسه باشد.`);
    if (newPass !== confirm) return setPassMessage("تکرار رمز یکسان نیست.");
    setBusy(true);
    try { await setPassword(newPass); } finally { setBusy(false); }
    setOldPass(""); setNewPass(""); setConfirm("");
    setPassMessage("رمز عبور ذخیره شد.");
  };

  const removePassword = async () => {
    setRemoving(false);
    if (hasPassword && !(await checkPassword(oldPass))) return setPassMessage("برای برداشتن رمز، رمز فعلی را در کادر «رمز فعلی» بنویسید.");
    await setPassword(null);
    setOldPass("");
    setPassMessage("رمز برداشته شد؛ اپ بدون رمز باز می‌شود.");
  };

  return (
    <ScreenShell scene="settings">
      <View style={styles.top}>
        <IconButton icon="arrow-right" label="بازگشت" onPress={() => router.back()} />
        <Text style={[styles.title, { color: palette.ink }]}>حساب کاربری</Text>
      </View>

      <Card>
        <AvatarPicker value={avatar} onChange={setAvatar} />
        <TextField label="نام" value={name} onChangeText={setName} maxLength={30} />
        <TextField label="نام کاربری" value={username} onChangeText={setUsername} autoCapitalize="none" maxLength={24} />
        {message ? <Notice text={message} tone="success" /> : null}
        <AppButton label="ذخیرهٔ اطلاعات" icon="check" onPress={saveInfo} />
      </Card>

      <SectionHeading title={hasPassword ? "تغییر رمز عبور" : "تعیین رمز عبور"} />
      <Card>
        {hasPassword ? <TextField label="رمز فعلی" value={oldPass} onChangeText={setOldPass} autoCapitalize="none" secureTextEntry /> : null}
        <TextField label="رمز جدید" value={newPass} onChangeText={setNewPass} autoCapitalize="none" secureTextEntry placeholder="دست‌کم ۴ نویسه" />
        <TextField label="تکرار رمز جدید" value={confirm} onChangeText={setConfirm} autoCapitalize="none" secureTextEntry />
        {passMessage ? <Notice text={passMessage} /> : null}
        <AppButton label={busy ? "در حال ذخیره…" : "ذخیرهٔ رمز"} icon="lock-outline" disabled={busy} onPress={() => void savePassword()} />
        {hasPassword ? <AppButton label="برداشتن رمز" tone="outline" compact onPress={() => setRemoving(true)} /> : null}
      </Card>

      <Card>
        <View style={styles.who}>
          <Avatar avatar={profile.avatar} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: palette.ink }]}>{profile.name}</Text>
            <Text style={[styles.sub, { color: palette.muted }]}>@{profile.username}</Text>
          </View>
        </View>
        {hasPassword ? <AppButton label="قفل‌کردن اپ" icon="lock" tone="soft" onPress={() => { lock(); router.back(); }} /> : null}
        <AppButton label="حذف حساب (اطلاعات خودروها می‌ماند)" tone="danger" compact onPress={() => setDeleting(true)} />
      </Card>

      <ConfirmSheet visible={removing} title="برداشتن رمز؟" message="بعد از این، هر کس گوشی را بردارد می‌تواند اپ را باز کند." confirmLabel="رمز برداشته شود" onCancel={() => setRemoving(false)} onConfirm={() => void removePassword()} />
      <ConfirmSheet visible={deleting} title="حذف حساب؟" message="فقط نام، آواتار و رمز حذف می‌شود؛ خودروها و سوابق شما می‌ماند. دفعهٔ بعد صفحهٔ ساخت حساب دوباره نشان داده می‌شود." confirmLabel="حساب حذف شود"
        onCancel={() => setDeleting(false)} onConfirm={() => { setDeleting(false); resetProfile(); router.back(); }} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  title: { fontSize: 22, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  who: { flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  name: { fontSize: 15, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  sub: { fontSize: 12, textAlign: "right" },
});
