export const themeNames = {
  emo: "Emo", gratiluz: "Gratiluz", colorido: "Colorido", nebulosa: "Nebulosa",
  neon: "Neon", pastel: "Pastel", oceano: "Oceano", terracota: "Terracota",
} as const;
export type ThemePreference = keyof typeof themeNames;
export const themeKeys = Object.keys(themeNames) as ThemePreference[];
export const darkThemes: ThemePreference[] = ["emo", "nebulosa", "neon", "oceano"];
export const isDarkTheme = (theme: ThemePreference) => darkThemes.includes(theme);

export type SemanticColors = {
  background: string; surfaceInteractive: string; borderSubtle: string;
  surface: string; onSurface: string; surfaceSecondary: string; onSurfaceSecondary: string;
  surfaceTertiary: string; onSurfaceTertiary: string; surfaceElevated: string;
  surfaceInverse: string; onSurfaceInverse: string;
  brand: string; onBrand: string; brandPrimary: string; onBrandPrimary: string;
  brandSecondary: string; onBrandSecondary: string; brandTertiary: string; onBrandTertiary: string;
  success: string; onSuccess: string; warning: string; onWarning: string;
  error: string; onError: string; info: string; onInfo: string;
  border: string; borderStrong: string; divider: string; muted: string;
  overlay: string; focusRing: string; protein: string; carbs: string; fats: string;
};

const originals: Record<"emo" | "gratiluz", SemanticColors> = {
  emo: {
    background: "#101114", surfaceInteractive: "#25282D", borderSubtle: "#272A30",
    surface: "#101114", onSurface: "#F3F5EF", surfaceSecondary: "#1A1C20", onSurfaceSecondary: "#DEE2D9",
    surfaceTertiary: "#25282D", onSurfaceTertiary: "#A8AEA4", surfaceElevated: "#202329",
    surfaceInverse: "#F3F5EF", onSurfaceInverse: "#151712",
    brand: "#B7FF2A", onBrand: "#182000", brandPrimary: "#B7FF2A", onBrandPrimary: "#182000",
    brandSecondary: "#79AFFF", onBrandSecondary: "#101A2D", brandTertiary: "#FFAD5B", onBrandTertiary: "#2A1707",
    success: "#65D982", onSuccess: "#0B2512", warning: "#FFAD5B", onWarning: "#2A1707",
    error: "#FF6F6A", onError: "#2B0908", info: "#79AFFF", onInfo: "#101A2D",
    border: "#25282D", borderStrong: "#454B55", divider: "#2A2D33", muted: "#8C938A",
    overlay: "rgba(4, 5, 7, 0.76)", focusRing: "#B7FF2A",
    protein: "#65D982", carbs: "#79AFFF", fats: "#FFAD5B",
  },
  gratiluz: {
    background: "#F7F3EA", surfaceInteractive: "#ECE7DC", borderSubtle: "#E7E0D4",
    surface: "#F7F3EA", onSurface: "#22251F", surfaceSecondary: "#FFFDF8", onSurfaceSecondary: "#3E433A",
    surfaceTertiary: "#ECE7DC", onSurfaceTertiary: "#5B6158", surfaceElevated: "#FFFFFF",
    surfaceInverse: "#22251F", onSurfaceInverse: "#FFFDF8",
    brand: "#39751E", onBrand: "#FFFFFF", brandPrimary: "#39751E", onBrandPrimary: "#FFFFFF",
    brandSecondary: "#495FAE", onBrandSecondary: "#FFFFFF", brandTertiary: "#9D531D", onBrandTertiary: "#FFFFFF",
    success: "#276C3B", onSuccess: "#FFFFFF", warning: "#914C12", onWarning: "#FFFFFF",
    error: "#AC3536", onError: "#FFFFFF", info: "#536BC1", onInfo: "#FFFFFF",
    border: "#ECE7DC", borderStrong: "#C7BEAE", divider: "#E4DED2", muted: "#777B72",
    overlay: "rgba(34, 37, 31, 0.46)", focusRing: "#39751E",
    protein: "#276C3B", carbs: "#536BC1", fats: "#9D531D",
  },
};

function palette(key: ThemePreference, surface: string, card: string, raised: string, ink: string,
  secondary: string, muted: string, primary: string, blue: string, warm: string): SemanticColors {
  const dark = isDarkTheme(key);
  const base = dark ? originals.emo : originals.gratiluz;
  const onAccent = dark ? "#0B1019" : "#FFFFFF";
  return {
    ...base, surface, background: surface, surfaceSecondary: card, surfaceElevated: card,
    surfaceTertiary: raised, surfaceInteractive: raised, border: raised, borderSubtle: raised,
    borderStrong: muted, divider: raised, onSurface: ink, surfaceInverse: ink, onSurfaceInverse: surface,
    onSurfaceSecondary: secondary, onSurfaceTertiary: muted, muted, brand: primary, brandPrimary: primary,
    brandSecondary: blue, brandTertiary: warm, onBrand: onAccent, onBrandPrimary: onAccent,
    onBrandSecondary: onAccent, onBrandTertiary: onAccent, focusRing: primary,
    info: blue, onInfo: onAccent, carbs: blue, fats: warm, protein: primary,
    ...(!dark && { success: "#217044", warning: "#8B4C0B", error: "#B32542" }),
  };
}

export const themePalettes: Record<ThemePreference, SemanticColors> = {
  ...originals,
  colorido: palette("colorido", "#FFF9F4", "#FFFFFF", "#F2E9FE", "#241A35", "#49385C", "#665476", "#7234C7", "#006DA8", "#BB4022"),
  nebulosa: palette("nebulosa", "#0D1026", "#191D3C", "#292C54", "#F6F4FF", "#DDD9FB", "#B9B7DD", "#C099FF", "#88B6FF", "#FF97D5"),
  neon: palette("neon", "#060F0C", "#101F19", "#1B3228", "#EDFFF5", "#CFE9DB", "#A3C6B4", "#39FF79", "#50EAD7", "#CBFF50"),
  pastel: palette("pastel", "#FFF7FC", "#FFFCFE", "#F0E5F4", "#35273E", "#5F4868", "#705B77", "#815087", "#456498", "#A64A58"),
  oceano: palette("oceano", "#061821", "#0D2B39", "#143E50", "#F1FCFF", "#CAEBF5", "#9BC4D3", "#52E0DD", "#79C6FF", "#FFBE81"),
  terracota: palette("terracota", "#FCF1E5", "#FFFAF3", "#F2DFCA", "#382319", "#603F31", "#755542", "#A33922", "#35695E", "#874E12"),
};

// A ordem acompanha as oito cores editoriais, a capa da Home e a do perfil.
const artwork = (orange: string, orangeSoft: string, lavender: string, lavenderDeep: string,
  lime: string, aqua: string, rose: string, amber: string, hero: string, cover: string) =>
  ({ orange, orangeSoft, lavender, lavenderDeep, lime, aqua, rose, amber, hero, cover });
const classic = artwork("#E95722", "#FF7A45", "#AFC2FF", "#718BDA", "#B7FF2A", "#6DD9D1", "#FF7A8A", "#FFC95E", "#BB421C", "#302959");
export const themeArtwork: Record<ThemePreference, typeof classic> = {
  emo: classic, gratiluz: classic,
  colorido: artwork("#FF704B","#FF9554","#9BD4FF","#785CE7","#C5EF47","#45DFC3","#FF6AAB","#FFCC42","#7633BE","#432578"),
  nebulosa: artwork("#CD96FF","#C497FF","#B3C7FF","#7663DF","#B8A0FF","#7FBCFF","#F390DD","#F4AEFF","#5738A6","#211A58"),
  neon: artwork("#C4F85E","#91FF51","#A7F3BB","#22886A","#39FF79","#4AF1C6","#9FFD89","#EAFF79","#106046","#093A29"),
  pastel: artwork("#F3A499","#FFBEAA","#C7D9FF","#AD91D6","#C6E9B9","#92DDCD","#F7B7DC","#FFE195","#815087","#573E70"),
  oceano: artwork("#FFAB79","#FFBFA3","#9CDEFF","#3188BE","#6BE4E4","#5DE2C1","#FBA396","#FFE48F","#075471","#07354D"),
  terracota: artwork("#E78256","#ED935B","#BAD7C3","#628F7B","#D5DFA0","#84CDBB","#E59578","#F7C279","#99391F","#593328"),
};

const cssName = (key: keyof SemanticColors) => `--uf-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
const semanticColor = (key: keyof SemanticColors) => typeof document !== "undefined" ? `var(${cssName(key)})` : themePalettes.emo[key];

export const colors = Object.fromEntries(
  (Object.keys(themePalettes.emo) as (keyof SemanticColors)[]).map((key) => [key, semanticColor(key)])
) as SemanticColors;

/**
 * Cores editoriais do UrsoFit. Elas complementam as cores semânticas do tema:
 * `colors` continua responsável por contraste e estados; esta paleta cria
 * reconhecimento imediato entre as áreas do produto.
 */
export const flatColors = Object.fromEntries(Object.entries(classic).map(([key, value]) =>
  [key, typeof document === "undefined" ? value : "var(--uf-art-" + key + ", " + value + ")"]
)) as typeof classic;

export type AppArea = "home" | "food" | "hydration" | "training" | "profile" | "game";

export const areaColors: Record<AppArea, string> = {
  home: flatColors.lime,
  food: flatColors.orange,
  hydration: flatColors.lavender,
  training: flatColors.aqua,
  profile: flatColors.amber,
  game: flatColors.lime,
};

export function themeCssVariables(theme: ThemePreference) {
  const palette = themePalettes[theme];
  return {
    ...Object.fromEntries((Object.keys(palette) as (keyof SemanticColors)[]).map(key => [cssName(key), palette[key]])),
    ...Object.fromEntries(Object.entries(themeArtwork[theme]).map(([key, value]) => ["--uf-art-" + key, value])),
  };
}

export function accentInk(accent: string) {
  return typeof document === "undefined" ? accent :
    "color-mix(in srgb, " + accent + " 40%, var(--uf-on-surface))";
}

export function withAlpha(color: string, opacity: number | string) {
  const normalized = typeof opacity === "number" ? Math.max(0, Math.min(1, opacity)) : parseInt(opacity.replace("#", ""), 16) / 255;
  if (color.startsWith("var(")) return `color-mix(in srgb, ${color} ${Math.round(normalized * 100)}%, transparent)`;
  const alpha = Math.round(normalized * 255).toString(16).padStart(2, "0");
  return color.startsWith("#") && (color.length === 4 || color.length === 7) ? `${color}${alpha}` : color;
}

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48, huge: 64 };
export const radius = { xs: 6, sm: 10, md: 16, lg: 22, xl: 30, pill: 999 };
export const flatLanguage = {
  cardRadius: radius.md,
  featureRadius: radius.xl,
  iconRadius: radius.md,
  selectedFillOpacity: 0.16,
  quietFillOpacity: 0.1,
} as const;
export const breakpoints = { compact: 320, mobile: 390, tablet: 768, navigationRail: 840, desktop: 1024, wide: 1440 };
export const layout = {
  contentMax: 1280,
  readingMax: 760,
  editorMax: 1440,
  sidebarExpanded: 236,
  sidebarCompact: 76,
  touchTarget: 44,
  control: 46,
};
export const typeScale = {
  pageTitle: { fontSize: 28, lineHeight: 34 },
  sectionTitle: { fontSize: 18, lineHeight: 24 },
  componentTitle: { fontSize: 15, lineHeight: 20 },
  body: { fontSize: 13, lineHeight: 19 },
  secondary: { fontSize: 11, lineHeight: 16 },
  caption: { fontSize: 10, lineHeight: 14 },
  metric: { fontSize: 24, lineHeight: 29 },
};
export const motion = { fastMs: 120, standardMs: 180, contextExitMs: 90, contextEnterMs: 130, contextTotalMs: 220 };
export const zIndex = { content: 0, navigation: 20, modal: 100, toast: 120 };
export const typography = {
  display: "BarlowCondensed_700Bold", displayMedium: "BarlowCondensed_600SemiBold", displayRegular: "BarlowCondensed_400Regular",
  text: "Inter_400Regular", textMedium: "Inter_500Medium", textSemiBold: "Inter_600SemiBold", textBold: "Inter_700Bold",
};

export function useTheme() {
  return { colors, spacing, radius, typography, typeScale, breakpoints, layout, motion, zIndex };
}
