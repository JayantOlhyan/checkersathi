/** "7", "07" and " 007 " are the same roll. Anything non-numeric is kept as typed. */
export const normRoll = (s: string) => {
  const t = s.normalize("NFC").trim().replace(/\s+/g, " ");
  return /^\d+$/.test(t) ? t.replace(/^0+(?=\d)/, "").padStart(2, "0") : t;
};
export const newId = () => Math.random().toString(36).slice(2, 10);
/** Dates are shown in Indian time wherever the server runs. */
export const fmtDay = (d: Date | string, locale: "en" | "hi", time = false) =>
  new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", ...(time && { hour: "numeric", minute: "2-digit" }) }).format(new Date(d));
export const rupees = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
/** "49" or "49.50" to paise. Null when it is not a price. */
export const toPaise = (s: string) => (/^\d{1,7}(\.\d{1,2})?$/.test(s.trim()) ? Math.round(Number(s) * 100) : null);
