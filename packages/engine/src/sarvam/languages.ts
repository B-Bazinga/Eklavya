import { post, type Route } from "./route";

/** Languages the teacher can speak, with a voice that suits teaching and a second one for the podcast. */
export const LANGUAGES = {
  "en-IN": { name: "English", english: "English", voice: "simran_en_edtech", second: "dev_en_conversational" },
  "hi-IN": { name: "हिन्दी", english: "Hindi", voice: "ritu_hi_edtech", second: "kabir_hi_conversational" },
  "bn-IN": { name: "বাংলা", english: "Bengali", voice: "roopa_bn_conversational", second: "arnab_bn_conversation" },
  "ta-IN": { name: "தமிழ்", english: "Tamil", voice: "meenakshi_ta_narration", second: "vijay_ta_narration" },
  "te-IN": { name: "తెలుగు", english: "Telugu", voice: "kavitha_te_narration", second: "raviteja_te_narration" },
  "mr-IN": { name: "मराठी", english: "Marathi", voice: "mrunal_mr_narration", second: "soham_mr_narration" },
  "gu-IN": { name: "ગુજરાતી", english: "Gujarati", voice: "pooja_gu_conversational", second: "bhavik_gu_conversation" },
  "kn-IN": { name: "ಕನ್ನಡ", english: "Kannada", voice: "chaitra_kn_narration", second: "prajwal_kn_narration" },
  "ml-IN": { name: "മലയാളം", english: "Malayalam", voice: "anagha_ml_companion", second: "midhun_ml_companion" },
  "pa-IN": { name: "ਪੰਜਾਬੀ", english: "Punjabi", voice: "harpreet_pa_narration", second: "anand_pa_conversation" },
  "od-IN": { name: "ଓଡ଼ିଆ", english: "Odia", voice: "jyotirmayee_or_edtech", second: "debasish_or_narration" },
} as const;
export type Language = keyof typeof LANGUAGES;

/** Languages in which notes and cards can be read, but that no voice speaks yet. */
export const READ_ONLY = {
  "as-IN": { name: "অসমীয়া", english: "Assamese" },
  "brx-IN": { name: "बड़ो", english: "Bodo" },
  "doi-IN": { name: "डोगरी", english: "Dogri" },
  "ks-IN": { name: "کٲشُر", english: "Kashmiri" },
  "kok-IN": { name: "कोंकणी", english: "Konkani" },
  "mai-IN": { name: "मैथिली", english: "Maithili" },
  "mni-IN": { name: "ꯃꯤꯇꯩꯂꯣꯟ", english: "Manipuri" },
  "ne-IN": { name: "नेपाली", english: "Nepali" },
  "sa-IN": { name: "संस्कृतम्", english: "Sanskrit" },
  "sat-IN": { name: "ᱥᱟᱱᱛᱟᱲᱤ", english: "Santali" },
  "sd-IN": { name: "सिन्धी", english: "Sindhi" },
  "ur-IN": { name: "اردو", english: "Urdu" },
} as const;
/** Every language that notes can be read in. */
export const READING = { ...LANGUAGES, ...READ_ONLY } as const;
export type Reading = keyof typeof READING;
export const isSpoken = (l: Reading): l is Language => l in LANGUAGES;
/** Kashmiri and Urdu are written from right to left. */
export const directionOf = (l: Reading): "rtl" | "ltr" => (l === "ks-IN" || l === "ur-IN" ? "rtl" : "ltr");

/** Realtime hearing calls Odia `or-IN`, the voice calls it `od-IN`. */
export function toLanguage(code: string | undefined): Language | null {
  const c = code === "or-IN" ? "od-IN" : code;
  return c && c in LANGUAGES ? (c as Language) : null;
}

const SCRIPTS: [RegExp, Language][] = [
  [/\p{Script=Bengali}/gu, "bn-IN"], [/\p{Script=Tamil}/gu, "ta-IN"], [/\p{Script=Telugu}/gu, "te-IN"],
  [/\p{Script=Gujarati}/gu, "gu-IN"], [/\p{Script=Kannada}/gu, "kn-IN"], [/\p{Script=Malayalam}/gu, "ml-IN"],
  [/\p{Script=Gurmukhi}/gu, "pa-IN"], [/\p{Script=Oriya}/gu, "od-IN"], [/\p{Script=Devanagari}/gu, "hi-IN"],
];
// Hindi and Marathi share a script; these words exist only in Marathi.
const MARATHI = /(^|\s)(आहे|आहेत|काय|कसे|कसा|कशी|मला|समजाव|शिकव|आणि|नाही|म्हणजे|कसं)(?=[\s?.!,]|$)|ळ/u;

/** The language of typed text, by its script. */
export function languageOf(text: string): Language {
  let best: Language = "en-IN";
  let most = 1;
  for (const [script, language] of SCRIPTS) {
    const n = text.match(script)?.length ?? 0;
    if (n > most) [best, most] = [language, n];
  }
  return best === "hi-IN" && MARATHI.test(text) ? "mr-IN" : best;
}

// Many people write their language in Latin letters. These words are Hindi and hardly ever English.
const HINDI = /\b(mujhe|mujhko|kya|kyu|kyun|kyon|kaise|kaisa|hai|hain|nahi|nahin|samajh|samjha|samjhao|samjhaiye|batao|bataiye|sikhao|karo|karna|hota|hoti|matlab|mera|meri|aur|kaun|kahan|kab|chahiye|padhna|padhao)\b/gi;
const ENGLISH = /\b(the|is|are|what|why|how|when|who|which|does|do|did|can|explain|teach|tell|show|about|of|and|for|with|me|my|this|that|in|an|between|please|help|solve)\b/i;

/** Whether text in Latin letters is Hindi. One such word may be a name. */
export const isRomanHindi = (text: string) => (text.match(HINDI)?.length ?? 0) >= 2;

/** Whether what was heard is written the way that language is. If not, it was a mistake of the ears. */
export function fits(language: Language, text: string): boolean {
  const written = languageOf(text);
  const north = (l: Language) => l === "hi-IN" || l === "mr-IN";
  return written === language || (north(written) && north(language));
}

/** The language of a typed question, also when it is written in Latin letters: "Mujhe Krebs cycle samajh nahi aata". */
export async function identify(route: Route, text: string, signal: AbortSignal): Promise<Language> {
  const written = languageOf(text);
  if (written !== "en-IN") return written;
  if (isRomanHindi(text)) return "hi-IN";
  // Plain English needs no question, and neither do one or two words: they may be from anywhere.
  if (ENGLISH.test(text) || text.trim().split(/\s+/).length < 3) return "en-IN";
  try {
    const res = await post(route, "/text-lid", { input: text.slice(0, 1000) }, signal);
    return toLanguage((await res.json() as { language_code?: string | null }).language_code ?? undefined) ?? "en-IN";
  } catch {
    return "en-IN";
  }
}
