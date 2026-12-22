"use client";
import type { T } from "./locale";

export class ApiError extends Error {
  constructor(public status: number, public code: string, public data: Record<string, unknown> = {}) { super(code); }
}
export async function api<R = Record<string, never>>(method: string, url: string, body?: unknown, raw?: { headers: Record<string, string> }): Promise<R> {
  let res: Response;
  try {
    res = await fetch(url, {
      method, body: raw ? (body as BodyInit) : body === undefined ? undefined : JSON.stringify(body),
      headers: raw?.headers ?? (body === undefined ? undefined : { "Content-Type": "application/json" }),
    });
  } catch { throw new ApiError(0, "offline"); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "server", data);
  return data as R;
}
export function explain(e: unknown, t: T): string {
  const c = e instanceof ApiError ? e.code : "server";
  const d = e instanceof ApiError ? e.data : {};
  switch (c) {
    case "offline": return t("You are offline. Check the connection and try again.", "इंटरनेट नहीं है। कनेक्शन देखकर फिर कोशिश करें।");
    case "signed_out": return t("Your session ended. Sign in again to continue.", "आपका सत्र समाप्त हो गया। जारी रखने के लिए फिर साइन इन करें।");
    case "stale": return t("This changed in another tab or on another device. Reload to see the latest version.", "यह किसी दूसरे टैब या डिवाइस पर बदल गया है। नया रूप देखने के लिए रीलोड करें।");
    case "slow_down": return t(`Too many codes. Try again in ${Math.ceil(Number(d.retry_after) / 60) > 1 ? `${Math.ceil(Number(d.retry_after) / 60)} minutes` : `${d.retry_after} seconds`}.`, `बहुत सारे कोड माँगे गए। ${Math.ceil(Number(d.retry_after) / 60) > 1 ? `${Math.ceil(Number(d.retry_after) / 60)} मिनट` : `${d.retry_after} सेकंड`} बाद कोशिश करें।`);
    case "code_wrong": return t("That code is not right. Check it and try again.", "यह कोड सही नहीं है। जाँचकर फिर डालें।");
    case "code_expired": return t("That code no longer works. Send a new one.", "यह कोड अब काम नहीं करेगा। नया कोड मँगाएँ।");
    case "confirm_again": return t("Please confirm with Google again.", "कृपया Google से फिर पुष्टि करें।");
    case "email_unavailable": return t("This server can’t send email yet, so codes are off.", "यह सर्वर अभी ईमेल नहीं भेज सकता, इसलिए कोड बंद हैं।");
    case "duplicate_rolls": return t(`These rolls appear twice: ${(d.rolls as string[]).join(", ")}`, `ये रोल नंबर दो बार हैं: ${(d.rolls as string[]).join(", ")}`);
    case "page_too_large": return t("That page is too large. Take the photo again.", "यह पन्ना बहुत बड़ा है। दोबारा फ़ोटो लें।");
    case "not_an_image": case "hash_mismatch": return t("That page did not arrive correctly. Try again.", "यह पन्ना ठीक से नहीं पहुँचा। फिर कोशिश करें।");
    case "too_many_pages": return t("This paper has too many pages.", "इस कॉपी में बहुत ज़्यादा पन्ने हैं।");
    case "missing_pages": return t("Add at least one page first.", "पहले कम से कम एक पन्ना जोड़ें।");
    case "has_pages": return t("This paper already has pages, so it can’t be marked absent.", "इस कॉपी में पन्ने हैं, इसलिए अनुपस्थित नहीं कर सकते।");
    case "locked": return t("This paper is locked. Reopen it to make changes.", "यह कॉपी लॉक है। बदलने के लिए इसे फिर खोलें।");
    case "old_version": return t("The marking scheme changed. Reload this paper.", "अंक योजना बदल गई है। यह कॉपी रीलोड करें।");
    case "exam_not_ready": return t("Publish the marking scheme before scanning.", "स्कैन करने से पहले अंक योजना प्रकाशित करें।");
    case "unresolved": return t("Some questions still need a decision.", "कुछ प्रश्नों पर अभी निर्णय बाकी है।");
    case "invalid": case "invalid_marks": return t("Something in this form is not valid. Check it and try again.", "इस फ़ॉर्म में कुछ सही नहीं है। जाँचकर फिर कोशिश करें।");
    case "plan_needed": return t("Your plan has ended, so new papers can’t be scanned. Open More, then Your plan. Papers already scanned can still be marked and exported.", "आपका प्लान ख़त्म हो गया है, इसलिए नई कॉपी स्कैन नहीं होगी। ‘और’ में ‘आपका प्लान’ खोलें। पहले स्कैन की हुई कॉपियाँ जाँच और निकाल सकते हैं।");
    case "plan_over": return t("That plan has already ended.", "यह प्लान पहले ही ख़त्म हो चुका है।");
    case "cannot_charge": return t("Charging needs at least one plan that is on sale with a price, and a line telling teachers how to pay.", "शुल्क चालू रखने के लिए कम से कम एक बिकाऊ प्लान का दाम और भुगतान का तरीका चाहिए।");
    case "title_mismatch": return t("The name does not match.", "नाम मेल नहीं खाता।");
    case "not_found": return t("This no longer exists, or you don’t have access.", "यह अब मौजूद नहीं है या आपको अनुमति नहीं है।");
    default: return t("Something went wrong on our side. Try again.", "हमारी तरफ़ कुछ गड़बड़ हुई। फिर कोशिश करें।");
  }
}
