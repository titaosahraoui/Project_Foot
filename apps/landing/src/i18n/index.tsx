import { createContext, useContext, type ReactNode } from "react";
import type { Locale } from "@/lib/routes";
import { en, type Messages } from "./en";
import { fr } from "./fr";

const MESSAGES: Record<Locale, Messages> = { fr, en };

export function messagesFor(locale: Locale): Messages {
  return MESSAGES[locale];
}

type I18n = { locale: Locale; t: Messages };

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <I18nContext.Provider value={{ locale, t: messagesFor(locale) }}>
      {children}
    </I18nContext.Provider>
  );
}

/** The current language and its copy. */
export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}
