export const REPLY_LANGUAGES = {
  en: "English", ru: "Русский", es: "Español", fr: "Français", de: "Deutsch",
  id: "Bahasa Indonesia", it: "Italiano", pt: "Português", nl: "Nederlands",
  pl: "Polski", uk: "Українська", tr: "Türkçe", ar: "العربية", hi: "हिन्दी",
  zh: "中文", ja: "日本語", ko: "한국어", vi: "Tiếng Việt",
} as const;

export type ReplyLanguage = keyof typeof REPLY_LANGUAGES;

export function isReplyLanguage(value: unknown): value is ReplyLanguage {
  return typeof value === "string" && Object.hasOwn(REPLY_LANGUAGES, value);
}

export function replyInstruction(value: unknown): string {
  return isReplyLanguage(value)
    ? "\n\nWrite owner-facing replies, decision questions and choices, and progress summaries in " +
      REPLY_LANGUAGES[value] + ". Preserve code, tool output, and names in their original language."
    : "";
}
