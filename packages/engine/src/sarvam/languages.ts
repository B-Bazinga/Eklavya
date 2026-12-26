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
