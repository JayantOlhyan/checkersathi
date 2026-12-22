/** "7", "07" and " 007 " are the same roll. Anything non-numeric is kept as typed. */
export const normRoll = (s: string) => {
  const t = s.normalize("NFC").trim().replace(/\s+/g, " ");
  return /^\d+$/.test(t) ? t.replace(/^0+(?=\d)/, "").padStart(2, "0") : t;
};
export const newId = () => Math.random().toString(36).slice(2, 10);
