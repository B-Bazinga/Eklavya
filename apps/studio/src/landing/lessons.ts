import type { Sketch } from "@eklavya/engine";

export const SKY = `
@panel "Why the sky is blue"
> Sunlight looks white, but it is every colour travelling together.
@note "Sunlight: all colours mixed"
> On its way to your eye it has to get through the air.
@diagram way 3x2
@node sun "Sun" 1,1 circle turmeric
@node air "Air molecules" 2,1 round peacock
@node eye "Your eye" 3,2 circle ink
@edge sun air "white light"
> Those tiny molecules push light sideways. We call that scattering.
@heading "Scattering" peacock
@underline air
> Blue light is pushed around far more than red, so it reaches you from every part of the sky.
@edge air eye "blue, from everywhere" peacock
@bullet "Blue: short wave, scattered a lot" peacock
@bullet "Red: long wave, goes nearly straight" sindoor
> And there is a neat rule behind it. Halve the wavelength, and scattering grows sixteen times.
@math "\\text{scattering} \\propto \\frac{1}{\\lambda^4}"
@note "Small change, big effect" turmeric`;

export const KREBS = `
@panel "The Krebs cycle"
> Picture a roundabout that never stops. Two carbon atoms drive in with acetyl CoA.
@cycle krebs 6 "Krebs cycle"
@step "Citrate" leaf
@step "Ketoglutarate" peacock
@step "Succinyl CoA" peacock
@step "Succinate" turmeric
@step "Malate" peacock
@step "Oxaloacetate" jamun
@bullet "In: 2 carbon atoms" leaf
> On the way round, two carbon atoms leave again as carbon dioxide. You are breathing them out right now.
@bullet "Out: 2 CO₂" sindoor
> But the real harvest is electrons. They ride away on carriers, mostly NADH.
@bullet "Harvest: 3 NADH, 1 FADH₂, 1 GTP" turmeric
> At the end oxaloacetate is back, ready to pick up the next two carbons.
@note "The end is the start again"`;

export const QUESTIONS = [
  { ask: "Wait, where did the FADH₂ come from?", back: "Good. Now back to our round trip.", lang: "en", answer: `
> From one single step, right here. Succinate gives two hydrogens away, and FAD takes them.
@circle succinate
@heading "Where FADH₂ comes from" turmeric
@bullet "Succinate → fumarate" turmeric
> It is the only step in the circle that uses FAD instead of NAD.` },
  { ask: "इसे आसान भाषा में बताओ", back: "अब आगे चलते हैं।", lang: "hi", answer: `
> इसे एक गोल चक्कर समझो। दो कार्बन अंदर आते हैं, और दो बाहर चले जाते हैं।
@heading "आसान भाषा में" peacock
@bullet "अंदर 2 कार्बन, बाहर 2 कार्बन" peacock
> हर चक्कर में जो ऊर्जा निकलती है, वह छोटी बैटरियों में भर जाती है।
@bullet "NADH = भरी हुई बैटरी" turmeric` },
  { ask: "Will this be in the exam?", back: "So, where were we?", lang: "en", answer: `
> Often, yes. A favourite question is what one turn gives you, so learn that line by heart.
@heading "For the exam" sindoor
@bullet "One turn: 3 NADH, 1 FADH₂, 1 GTP, 2 CO₂" sindoor` },
];

export const LEVER = `
@panel "Why a long handle helps"
> Your book shows a lever. Let me draw it so that you can feel it.
@sketch lever "a lever with a stone and a hand"
> The stone is heavy, but it sits close to the turning point.
@bullet "Stone: heavy and near" sindoor
> Your hand is weak, but it has the long side.
@bullet "Hand: light and far" leaf
> So both sides can balance, and that is the formula on your page.
@math "F_1 \\, d_1 = F_2 \\, d_2"
@note "Three times as far, a third of the force" turmeric`;

export const LEVER_SKETCH: Record<string, Sketch> = {
  lever: { shapes: [
    { kind: "area", points: [[170, 250], [205, 320], [135, 320]], pen: "peacock", text: "" },
    { kind: "line", points: [[60, 262], [540, 232]], pen: "ink", text: "" },
    { kind: "circle", points: [[84, 214], [124, 256]], pen: "sindoor", text: "" },
    { kind: "line", points: [[512, 130], [512, 222]], pen: "leaf", text: "" },
    { kind: "line", points: [[498, 202], [512, 224], [526, 202]], pen: "leaf", text: "" },
    { kind: "label", points: [[52, 140]], pen: "sindoor", text: "The stone" },
    { kind: "label", points: [[440, 100]], pen: "leaf", text: "Your hand" },
    { kind: "label", points: [[116, 352]], pen: "peacock", text: "Turning point" },
  ] },
};

export const LANGUAGES = [
  ["en", "A question is never too small.", "ink", 58, 0], ["hi", "कोई सवाल छोटा नहीं होता।", "peacock", 46, 15], ["bn", "কোনো প্রশ্নই ছোট নয়।", "leaf", 42, 3],
  ["ta", "எந்தக் கேள்வியும் சிறியதல்ல.", "turmeric", 42, 4], ["te", "ఏ ప్రశ్నా చిన్నది కాదు.", "sindoor", 46, 9], ["gu", "કોઈ સવાલ નાનો નથી.", "jamun", 42, 34],
  ["kn", "ಯಾವ ಪ್ರಶ್ನೆಯೂ ಚಿಕ್ಕದಲ್ಲ.", "ink", 42, 1], ["ml", "ഒരു ചോദ്യവും ചെറുതല്ല.", "peacock", 40, 21], ["pa", "ਕੋਈ ਸਵਾਲ ਛੋਟਾ ਨਹੀਂ ਹੁੰਦਾ।", "leaf", 44, 7],
  ["or", "କୌଣସି ପ୍ରଶ୍ନ ଛୋଟ ନୁହେଁ।", "turmeric", 40, 30], ["mr", "कोणताही प्रश्न लहान नसतो.", "sindoor", 46, 12],
] as const;

export const FEATHER = `
@panel "Why a feather shines"
> Look at this feather. There is almost no blue colour in it.
@picture feather "peacock feather" "The eye of a peacock feather"
> Grind it to powder, and all you get is brown dust.
@bullet "One pigment: dark brown" turmeric
@bullet "Ground up: brown dust" sindoor
> So the blue is not a paint. A tiny grid of rods sends it back.
@heading "A grid of rods" peacock
@bullet "Blue fits, and comes back" peacock
@bullet "The rest cancels out" sindoor
@note "Other distance, other colour"
> Now look at the eye again. Every colour in it is made this way.
@point feather`;
export const FEATHER_PICTURE = { feather: { src: "/art/feather.webp", w: 1100, h: 1100, credit: "" } };
