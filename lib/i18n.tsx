"use client";
import { createContext, useContext } from "react";
import { pick, type Locale } from "./locale";
const Ctx = createContext<Locale>("en");
export const LocaleProvider = ({ locale, children }: { locale: Locale; children: React.ReactNode }) => <Ctx value={locale}>{children}</Ctx>;
export const useLocale = () => useContext(Ctx);
/** t("English", "हिन्दी"). Both languages sit side by side, so neither can be forgotten. */
export const useT = () => pick(useContext(Ctx));
