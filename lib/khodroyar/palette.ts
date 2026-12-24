export type Palette = {
  petrol: string;
  petrolSoft: string;
  /** رنگ متن/آیکون تأکیدی روی زمینهٔ عادی */
  accent: string;
  onPetrol: string;
  mint: string;
  paper: string;
  surface: string;
  surfaceAlt: string;
  inputBg: string;
  ink: string;
  muted: string;
  faint: string;
  line: string;
  track: string;
  handle: string;
  amber: string;
  amberSoft: string;
  amberInk: string;
  amberMuted: string;
  coral: string;
  coralSoft: string;
  greenSoft: string;
  infoBg: string;
  infoBorder: string;
  chart: string;
  /** تم‌های رنگی (پرو): پس‌زمینهٔ رنگی و تصویر خودرو پشت صفحه‌ها */
  colorful: boolean;
  /** رنگ تصویر کم‌رنگ خودرو در پس‌زمینه */
  backdrop: string;
  backdropIcon: string;
};

export const lightPalette: Palette = {
  petrol: "#123B3A",
  petrolSoft: "#1D514E",
  accent: "#123B3A",
  onPetrol: "#FFFFFF",
  mint: "#BFE4D7",
  paper: "#F5F4EE",
  surface: "#FFFFFF",
  surfaceAlt: "#F7F8F4",
  inputBg: "#FBFCFA",
  ink: "#1F2B2A",
  muted: "#687775",
  faint: "#87938F",
  line: "#E5E8E2",
  track: "#EEF2EF",
  handle: "#CAD2CD",
  amber: "#C78B2C",
  amberSoft: "#FFF0D4",
  amberInk: "#805816",
  amberMuted: "#806C4B",
  coral: "#B95345",
  coralSoft: "#FCE9E4",
  greenSoft: "#E2F2EB",
  infoBg: "#EAF2EC",
  infoBorder: "#DCE8DF",
  chart: "#58A189",
  colorful: false,
  backdrop: "transparent",
  backdropIcon: "car-sports",
};

export const darkPalette: Palette = {
  petrol: "#2A7570",
  petrolSoft: "#3A8A84",
  accent: "#7CCBB6",
  onPetrol: "#FFFFFF",
  mint: "#BFE4D7",
  paper: "#0F1716",
  surface: "#1A2524",
  surfaceAlt: "#17211F",
  inputBg: "#141E1D",
  ink: "#E6EEEC",
  muted: "#9AAAA7",
  faint: "#7F908C",
  line: "#2D3B39",
  track: "#26332F",
  handle: "#42524E",
  amber: "#E0A84A",
  amberSoft: "#3A2F17",
  amberInk: "#F0C478",
  amberMuted: "#C9B48C",
  coral: "#E58A7C",
  coralSoft: "#3C2220",
  greenSoft: "#1F3A33",
  infoBg: "#1B2E29",
  infoBorder: "#2A423B",
  chart: "#58A189",
  colorful: false,
  backdrop: "transparent",
  backdropIcon: "car-sports",
};

export type ThemeId = "classic" | "ocean" | "sunset" | "violet" | "racing";

export interface ThemeDef {
  id: ThemeId;
  name: string;
  caption: string;
  /** تم‌های پرو: صفحه‌های رنگی با تصویر خودرو */
  pro: boolean;
  swatch: string;
  light: Partial<Palette>;
  dark: Partial<Palette>;
}

/** پنج تم: دو تم رایگان ساده و سه تم پرو با پس‌زمینهٔ رنگی و تصویر خودرو. */
export const THEMES: ThemeDef[] = [
  {
    id: "classic",
    name: "سبز نفتی",
    caption: "تم پیش‌فرض، آرام و خوانا",
    pro: false,
    swatch: "#123B3A",
    light: {},
    dark: {},
  },
  {
    id: "ocean",
    name: "آبی اقیانوس",
    caption: "روشن و تمیز",
    pro: false,
    swatch: "#1E4E8C",
    light: {
      petrol: "#1E4E8C", petrolSoft: "#2B63A8", accent: "#1E4E8C", mint: "#CFE0FA", paper: "#F2F6FB",
      surfaceAlt: "#F3F7FC", inputBg: "#F8FAFD", ink: "#1A2638", muted: "#62708A", faint: "#8592A8", line: "#E0E7F1",
      track: "#E9EFF7", handle: "#C6D0E0", greenSoft: "#E3EDFB", infoBg: "#E8F0FB", infoBorder: "#D5E2F4", chart: "#4A86C8",
    },
    dark: {
      petrol: "#3C77C2", petrolSoft: "#4E88D0", accent: "#8DBBF0", mint: "#CFE0FA", paper: "#0E1520",
      surface: "#182231", surfaceAlt: "#141D2B", inputBg: "#111A27", ink: "#E6ECF5", muted: "#9AA8BF", faint: "#7F8DA6",
      line: "#2A3850", track: "#222F44", handle: "#3D4E6B", greenSoft: "#1D2F4A", infoBg: "#1A2A42", infoBorder: "#2A4062", chart: "#4A86C8",
    },
  },
  {
    id: "sunset",
    name: "غروب نارنجی",
    caption: "صفحهٔ رنگی با خودروی اسپرت",
    pro: true,
    swatch: "#D2601F",
    light: {
      petrol: "#C2551B", petrolSoft: "#D86A2E", accent: "#B24A14", mint: "#FFD9BC", paper: "#FFE7D2",
      surface: "#FFF8F1", surfaceAlt: "#FFF0E3", inputBg: "#FFFBF7", ink: "#33200F", muted: "#7A5A40", faint: "#9C7F67", line: "#F2D3B8",
      track: "#F9E1CC", handle: "#E6C3A5", greenSoft: "#FFE4CF", infoBg: "#FFEBDA", infoBorder: "#F5D2B5", chart: "#E0792F",
      colorful: true, backdrop: "rgba(194, 85, 27, 0.13)", backdropIcon: "car-sports",
    },
    dark: {
      petrol: "#D2601F", petrolSoft: "#E07434", accent: "#FFA867", mint: "#FFD9BC", paper: "#1E120A",
      surface: "#2C1A0F", surfaceAlt: "#251609", inputBg: "#21140A", ink: "#FBEBDD", muted: "#CBA68A", faint: "#A98A71", line: "#4A2E1A",
      track: "#3A2415", handle: "#5C3D27", greenSoft: "#4A2A15", infoBg: "#3A2314", infoBorder: "#5A3820", chart: "#E0792F",
      colorful: true, backdrop: "rgba(255, 168, 103, 0.10)", backdropIcon: "car-sports",
    },
  },
  {
    id: "violet",
    name: "شب بنفش",
    caption: "صفحهٔ رنگی با خودروی شهری",
    pro: true,
    swatch: "#5B3FA8",
    light: {
      petrol: "#5B3FA8", petrolSoft: "#7152C2", accent: "#4F349A", mint: "#DCD0FA", paper: "#E9E0FB",
      surface: "#F9F6FF", surfaceAlt: "#F1EBFD", inputBg: "#FCFAFF", ink: "#241A3D", muted: "#6A5C8C", faint: "#8D80AD", line: "#D9CEF2",
      track: "#E4DAF8", handle: "#C7B9E8", greenSoft: "#E6DDFB", infoBg: "#EDE5FC", infoBorder: "#D8CCF3", chart: "#7C5CD0",
      colorful: true, backdrop: "rgba(91, 63, 168, 0.13)", backdropIcon: "car-side",
    },
    dark: {
      petrol: "#7152C2", petrolSoft: "#8663D6", accent: "#BFA8FF", mint: "#DCD0FA", paper: "#150F24",
      surface: "#21183A", surfaceAlt: "#1B1330", inputBg: "#181028", ink: "#EFE9FB", muted: "#B3A5D6", faint: "#9487B8", line: "#3A2E5C",
      track: "#2B2148", handle: "#4C3E75", greenSoft: "#33265A", infoBg: "#2A2048", infoBorder: "#41336C", chart: "#7C5CD0",
      colorful: true, backdrop: "rgba(191, 168, 255, 0.10)", backdropIcon: "car-side",
    },
  },
  {
    id: "racing",
    name: "قرمز مسابقه‌ای",
    caption: "صفحهٔ رنگی با خودروی مسابقه",
    pro: true,
    swatch: "#B3202A",
    light: {
      petrol: "#B3202A", petrolSoft: "#CB3540", accent: "#A11A24", mint: "#FFD0D3", paper: "#FBDFE0",
      surface: "#FFF7F7", surfaceAlt: "#FFEDEE", inputBg: "#FFFAFA", ink: "#341416", muted: "#80504F", faint: "#A47776", line: "#F0CACC",
      track: "#F8DADC", handle: "#E5B5B8", greenSoft: "#FFE0E2", infoBg: "#FFE8EA", infoBorder: "#F3CDD0", chart: "#D2454F",
      colorful: true, backdrop: "rgba(179, 32, 42, 0.12)", backdropIcon: "car-convertible",
    },
    dark: {
      petrol: "#CB3540", petrolSoft: "#DB4A55", accent: "#FF9097", mint: "#FFD0D3", paper: "#1D0E10",
      surface: "#2B1517", surfaceAlt: "#241012", inputBg: "#200E10", ink: "#FBE9EA", muted: "#CFA3A5", faint: "#AB8789", line: "#4A2427",
      track: "#3A1D20", handle: "#5C3135", greenSoft: "#4A1F23", infoBg: "#3A1B1E", infoBorder: "#592A2E", chart: "#D2454F",
      colorful: true, backdrop: "rgba(255, 144, 151, 0.09)", backdropIcon: "car-convertible",
    },
  },
];

export function getTheme(id: string | null | undefined): ThemeDef {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}

export function buildPalette(themeId: ThemeId, scheme: "light" | "dark"): Palette {
  const theme = getTheme(themeId);
  return { ...(scheme === "dark" ? darkPalette : lightPalette), ...(scheme === "dark" ? theme.dark : theme.light) };
}

/** تم پرو فقط برای کاربر پرو اعمال می‌شود؛ در غیر این صورت به تم پیش‌فرض برمی‌گردد. */
export function resolveThemeId(selected: ThemeId, isPro: boolean): ThemeId {
  return getTheme(selected).pro && !isPro ? "classic" : selected;
}
