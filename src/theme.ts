import { Platform, type TextStyle, type ViewStyle } from "react-native";

/** Charcoal brand scale, matching the web app's `brand` palette. */
export const brand = {
  50: "#f4f6f8",
  100: "#e8ebf0",
  200: "#d3d8e0",
  300: "#aeb6c3",
  400: "#838d9d",
  500: "#4b5463",
  600: "#2d3441",
  700: "#242a36",
  800: "#1d222c",
} as const;

export const colors = {
  brand: brand[500],
  /** Filled buttons: a touch deeper than the brand charcoal so white labels stay legible. */
  primary: brand[600],
  primaryPressed: brand[700],
  /** Charcoal text on white surfaces. */
  primaryText: brand[700],
  primarySoft: brand[50],
  primaryTint: brand[100],

  ink: "#161b26",
  text: "#3f4757",
  muted: "#6b7385",
  subtle: "#9aa1b0",
  border: "#eceef3",
  borderStrong: "#dcdfe7",
  background: "#f6f7fa",
  surface: "#ffffff",
  surfaceMuted: "#f2f3f7",
  skeleton: "#eceef3",

  success: "#15803d",
  successSoft: "#e7f6ec",
  danger: "#c42b2b",
  dangerSoft: "#fdecec",
  warning: "#a15c07",
  warningSoft: "#fff4dc",
  info: "#1d4ed8",
  infoSoft: "#eaf0ff",
  white: "#ffffff",
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;

export const shadow: ViewStyle = Platform.select<ViewStyle>({
  ios: { shadowColor: "#1b2236", shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  android: { elevation: 2 },
  default: {},
});

export const type = {
  display: { fontSize: 28, fontWeight: "800", letterSpacing: -0.8, color: colors.ink },
  title: { fontSize: 22, fontWeight: "800", letterSpacing: -0.5, color: colors.ink },
  heading: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2, color: colors.ink },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
  small: { fontSize: 13, lineHeight: 19, color: colors.muted },
  label: { fontSize: 13, fontWeight: "700", color: colors.ink },
  eyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 1.1, textTransform: "uppercase", color: colors.primaryText },
} satisfies Record<string, TextStyle>;
