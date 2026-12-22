export type Locale = "en" | "hi";
export type T = (en: string, hi: string) => string;
export const pick = (l: Locale): T => (en, hi) => (l === "hi" ? hi : en);
