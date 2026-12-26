import { BeatMaker, ChalkReader, guess, newCard, type Language, type Mark, type Notes, type QuizItem } from "@eklavya/engine";
import { store, type Lesson, type LessonPicture, type StoredBeat } from "./store";

type Written = {
  id: string; title: string; question: string; language: Language; script: string;
  /** Beats are named by words that occur in their sentence. */
  notes: { summary: string; confused: string; sections: { title: string; paragraphs: [text: string, says: string][]; points: string[] }[] };
  cards: [front: string, back: string, says: string][];
  quiz: [question: string, options: string[], answer: number, why: string, says: string][];
  pictures?: Record<string, LessonPicture & { file: string }>;
};

const WRITTEN: Written[] = [
  {
    id: "example-feather", title: "Why a peacock feather shines", question: "Why does a peacock feather shine?", language: "en-IN",
    script: `
@panel "Why a peacock feather shines"
> Look at this feather. The strange thing is that there is almost no blue colour in it.
@picture feather "peacock feather" "The eye of a peacock feather"
@heading "What is really inside" peacock
@bullet "One pigment: melanin, dark brown" turmeric
> Grind it to powder, and all you get is brown dust.
@bullet "Ground up: brown dust" sindoor
> So the blue is not a paint. It is made by the shape of something very small.
@note "The colour is a structure, not a dye" peacock
@panel "How a structure makes a colour"
> Every thin branch holds tiny rods of melanin, stacked in a regular grid.
@diagram grid 3x2 "Light meets the grid"
@node light "White light" 1,1 icon:sun turmeric big
@node rods "Grid of rods" 2,1 round peacock
@edge light rods
> At each layer, a little of the light turns back.
@node back "Blue comes back" 3,1 icon:eye peacock big
@edge rods back "waves in step" peacock
> Waves that fit the distance between the layers come back in step and add up. The others cancel out.
@node gone "Others cancel" 2,2 cloud sindoor
@edge rods gone "" sindoor dashed
@bullet "In step: bright" leaf
@bullet "Out of step: gone" sindoor
> The distance decides the colour. A little wider, and blue becomes green.
@table Rods apart | Colour you see
@row about 140 nm | blue
@row about 150 nm | green
@row about 165 nm | yellow
@note "Same material, another distance, another colour" turmeric
@ask "What would happen to the colour if the feather were stretched a little?"`,
    notes: {
      summary: "A peacock feather has almost no blue pigment. Its colours come from a regular grid of tiny melanin rods that sends back only the light that fits it.",
      confused: "A pigment swallows some colours and keeps its own colour when it is ground up. A structure sends some colours back and loses its colour when it is destroyed.",
      sections: [
        { title: "What is really inside", paragraphs: [["The only pigment is melanin, which is dark brown. Ground to powder, the feather is brown dust, so the blue cannot be a dye.", "Grind it"]], points: ["The colour is a structure, not a dye"] },
        { title: "How a structure makes a colour", paragraphs: [["Rods of melanin are stacked in a regular grid. At each layer a little light turns back.", "At each layer"], ["Waves that fit the distance between the layers come back in step and add up. All others cancel out.", "come back in step"], ["The distance decides the colour. At about 140 nm the feather is blue, a little wider it is green.", "distance decides"]], points: ["About 140 nm: blue", "About 150 nm: green", "About 165 nm: yellow"] },
      ],
    },
    cards: [
      ["Which pigment is in a peacock feather?", "Only melanin, which is dark brown.", "no blue colour"],
      ["What happens to the blue when a feather is ground to powder?", "It is gone. The structure that made it is destroyed.", "Grind it"],
      ["Why does only blue come back from the grid?", "Its waves fit the distance between the layers, so they come back in step and add up.", "come back in step"],
      ["What changes when the rods are a little further apart?", "The colour moves from blue towards green and yellow.", "distance decides"],
    ],
    quiz: [
      ["How could you show that the blue is not a dye?", ["Wash the feather", "Grind the feather", "Dry the feather", "Look at it at night"], 1, "Grinding destroys the grid, and with it the colour. A dye would still be blue as powder. Washing is tempting, but many dyes survive water too.", "Grind it"],
      ["What decides which colour comes back?", ["How much melanin there is", "How bright the light is", "The distance between the rods", "The age of the bird"], 2, "Only waves that fit the distance come back in step. More melanin makes the colour deeper, but not another one.", "distance decides"],
      ["Which of these shines in the same way?", ["A soap bubble", "A red rose", "A green leaf", "Blue ink"], 0, "In a soap bubble too, light from two surfaces adds up or cancels. Roses, leaves and ink have pigments.", "in step"],
    ],
    pictures: { feather: { file: "/art/feather.webp", w: 1024, h: 1024, title: "The eye of a peacock feather", credit: "Made with Gemini for this example", url: "" } },
  },
  {
    id: "example-sky", title: "Why the sky is blue", question: "Why is the sky blue?", language: "en-IN",
    script: `
@panel "Why the sky is blue"
> Sunlight looks white, but it is every colour travelling together.
@note "Sunlight: all colours mixed"
> On its way to your eye it has to get through the air.
@diagram way 3x2
@node sun "Sun" 1,1 icon:sun turmeric big
@node air "Air molecules" 2,1 icon:wind peacock
@node eye "Your eye" 3,2 icon:eye ink big
@edge sun air "white light"
> Those tiny molecules push light sideways. We call that scattering.
@heading "Scattering" peacock
@underline air
> Blue light is pushed around far more than red, so it reaches you from every part of the sky.
@edge air eye "blue, from everywhere" peacock
@bullet "Blue: short wave, scattered a lot" peacock
@bullet "Red: long wave, goes nearly straight" sindoor
@panel "How strong is the effect?"
> There is a neat rule behind it. Halve the wavelength, and scattering grows sixteen times.
@math "\\text{scattering} \\propto \\frac{1}{\\lambda^4}"
> Look how steeply it falls from violet on the left to red on the right.
@plot "(400/x)^4" 400..700 "by wavelength (nm)" peacock
@note "Small change, big effect" turmeric
@panel "Then why is a sunset red?"
> In the evening the sun is low, so its light crosses much more air.
@table When | Way through air | What is left
@row Noon | short | almost all colours
@row Sunset | about 38 times longer | mostly red
> By the time it reaches you, the blue has been scattered away to somebody else's sky.
@note "At sunset the blue is lost on the way" sindoor
@ask "Violet has an even shorter wave than blue. So why is the sky not violet?"`,
    notes: {
      summary: "Sunlight holds all colours. Air scatters the short blue waves far more than the long red ones, so blue reaches us from the whole sky.",
      confused: "The sky does not reflect the sea. Its colour is made in the air itself.",
      sections: [
        { title: "Why the sky is blue", paragraphs: [["On its way to the eye, light meets molecules that are much smaller than its waves. They send it off in all directions.", "push light sideways"], ["Blue is sent around far more than red, so it reaches the eye from every part of the sky.", "pushed around"]], points: ["Scattering changes the direction, not the colour"] },
        { title: "How strong is the effect?", paragraphs: [["The strength goes with $\\frac{1}{\\lambda^4}$. Half the wavelength means sixteen times the scattering.", "neat rule"]], points: ["$\\text{scattering} \\propto \\frac{1}{\\lambda^4}$"] },
        { title: "Then why is a sunset red?", paragraphs: [["In the evening the light crosses about 38 times more air. The blue is lost on the way, and mostly red is left.", "sun is low"]], points: [] },
      ],
    },
    cards: [
      ["Why does blue light reach us from every part of the sky?", "Air molecules scatter short waves in all directions, and blue has a short wave.", "pushed around"],
      ["How much more is light scattered when its wavelength is halved?", "Sixteen times: $2^4$.", "neat rule"],
      ["Why is the sun red in the evening?", "Its light crosses much more air, and the blue is scattered away before it arrives.", "sun is low"],
      ["Does scattering change the colour of a single ray?", "No. It only changes the direction.", "push light sideways"],
    ],
    quiz: [
      ["What would the sky look like without air?", ["Blue, only darker", "Black, even by day", "White", "Red"], 1, "Without molecules nothing sends light sideways. Darker blue is tempting, but there would be no scattering at all.", "push light sideways"],
      ["Which light goes most nearly straight through the air?", ["Violet", "Blue", "Green", "Red"], 3, "Red has the longest wave and is scattered least.", "pushed around"],
      ["Halving the wavelength makes scattering", ["2 times stronger", "4 times stronger", "16 times stronger", "weaker"], 2, "It goes with the fourth power, and two to the fourth is sixteen.", "neat rule"],
    ],
  },
  {
    id: "example-curd", title: "दही कैसे जमता है", question: "दूध से दही कैसे बनता है?", language: "hi-IN",
    script: `
@panel "दही कैसे जमता है"
> एक चम्मच दही पूरे बर्तन के दूध को दही बना देता है। इतना छोटा चम्मच इतना बड़ा काम कैसे करता है?
@note "एक चम्मच में करोड़ों bacteria" leaf
> उस चम्मच में जीवित bacteria होते हैं, और गरम दूध उनके लिए दावत है।
@cycle curd 4 "दूध से दही"
@step "दूध की चीनी (lactose)" turmeric
@step "Bacteria खाते हैं" leaf icon:bacteria
@step "Lactic acid बनता है" sindoor icon:drop
@step "Bacteria बढ़ते हैं" leaf
> वे दूध की चीनी खाते हैं और बदले में lactic acid छोड़ते हैं। इसी से दही खट्टा होता है।
@bullet "खट्टापन = lactic acid" sindoor
@panel "पतला दूध गाढ़ा क्यों हो जाता है?"
> अब acid दूध के protein पर असर करता है। Casein के गोले आपस में जुड़ने लगते हैं।
@diagram net 3x1
@node free "अलग-अलग casein" 1,1 circle peacock
@node acid "Acid" 2,1 cloud sindoor
@node mesh "Protein का जाल" 3,1 round peacock
@edge free acid
@edge acid mesh "जुड़ते हैं"
> उनका जाल पानी को पकड़ लेता है, और दूध जम जाता है।
@note "जाल पानी को पकड़ता है" peacock
> ठंड में bacteria सुस्त हो जाते हैं। इसलिए सर्दियों में बर्तन को कंबल में लपेटते हैं।
@bullet "सबसे अच्छा: लगभग 40 °C" turmeric
@ask "अगर दूध उबलता हुआ हो और उसी में दही डाल दें, तो क्या होगा?"`,
    notes: {
      summary: "दही के bacteria दूध की चीनी से lactic acid बनाते हैं। यह acid दूध के protein को एक जाल में जोड़ देता है, और दूध जम जाता है।",
      confused: "दही सूखकर गाढ़ा नहीं होता। पानी उसी में रहता है, बस protein के जाल में बंध जाता है।",
      sections: [
        { title: "चम्मच में क्या है", paragraphs: [["एक चम्मच दही में करोड़ों जीवित bacteria होते हैं। वे lactose खाते हैं और lactic acid छोड़ते हैं।", "चीनी खाते"]], points: ["खट्टापन lactic acid से आता है"] },
        { title: "दूध क्यों जमता है", paragraphs: [["Acid के कारण casein के गोले आपस में जुड़ते हैं और एक जाल बनाते हैं।", "acid दूध"], ["जाल पानी को पकड़ लेता है। ठंड में bacteria सुस्त होते हैं, इसलिए गरमी चाहिए।", "ठंड में"]], points: ["सबसे अच्छा तापमान लगभग 40 °C"] },
      ],
    },
    cards: [
      ["दही खट्टा क्यों होता है?", "Bacteria lactose से lactic acid बनाते हैं।", "चीनी खाते"],
      ["दूध जमता क्यों है?", "Acid से casein जुड़कर जाल बनाता है, और जाल पानी को पकड़ लेता है।", "जाल पानी"],
      ["सर्दियों में बर्तन को क्यों लपेटते हैं?", "ठंड में bacteria सुस्त हो जाते हैं। उन्हें लगभग 40 °C चाहिए।", "ठंड में"],
    ],
    quiz: [
      ["उबलते दूध में दही डालने से क्या होगा?", ["दही जल्दी जमेगा", "Bacteria मर जाएंगे", "दूध मीठा हो जाएगा", "कुछ नहीं बदलेगा"], 1, "उबलते दूध में bacteria जीवित नहीं रहते। गरमी मदद करती है, पर केवल लगभग 40 °C तक।", "दावत"],
      ["दूध को गाढ़ा कौन करता है?", ["चीनी", "पानी का उड़ना", "Protein का जाल", "मलाई"], 2, "Casein का जाल पानी को पकड़ लेता है। पानी उड़ता नहीं है।", "जाल पानी"],
      ["Bacteria दूध में क्या खाते हैं?", ["Lactose", "Casein", "पानी", "Calcium"], 0, "Lactose दूध की चीनी है। Casein जाल बनाता है, पर भोजन lactose है।", "चीनी खाते"],
    ],
  },
];

function build(w: Written): Lesson {
  const reader = new ChalkReader();
  const maker = new BeatMaker();
  const beats: StoredBeat[] = [];
  const marks: Mark[] = [];
  for (const e of [...reader.feed(`${w.script.trim()}\n`), ...reader.end()].flatMap((l) => maker.take(l))) {
    if (e.type === "beat") beats.push({ id: e.beat.id, say: e.beat.say, marks: e.beat.marks, start: 0, end: 0, panel: 0, by: "teacher" });
    if (e.type === "mark") marks.push(e.mark);
  }
  let [at, panel] = [0, -1];
  for (const b of beats) {
    panel += b.marks.filter((m) => m.kind === "panel").length;
    Object.assign(b, { start: at, end: at + guess(b.say), panel: Math.max(0, panel) });
    at = b.end + 0.14;
  }
  const beat = (words: string) => beats.find((b) => b.say.includes(words))?.id ?? 0;
  const notes: Notes = {
    summary: w.notes.summary, confused: w.notes.confused,
    sections: w.notes.sections.map((s) => ({ title: s.title, points: s.points, beat: beat(s.paragraphs[0]![1]), paragraphs: s.paragraphs.map(([text, says]) => ({ text, beat: beat(says) })) })),
  };
  const quiz: QuizItem[] = w.quiz.map(([question, options, answer, why, says]) => ({ question, options, answer, why, beat: beat(says) }));
  const now = Date.now();
  return {
    id: w.id, title: w.title, question: w.question, language: w.language, created: now, updated: now, seconds: at, beats, sketches: {}, strokes: [], sources: [], material: null, example: true,
    pictures: Object.fromEntries(Object.entries(w.pictures ?? {}).map(([k, { file: _, ...about }]) => [k, about])),
    memory: [{ role: "user", content: `The student asks: ${w.question}` }, { role: "assistant", content: w.script.trim() }], plan: null, left: [],
    kit: { language: w.language, notes, quiz, cards: w.cards.map(([front, back, says], i) => newCard({ front, back, beat: beat(says) }, `${w.id}-${i}`)) },
  };
}

export const exampleLessons = () => WRITTEN.map(build);
export const EXAMPLE_PICTURES = WRITTEN.flatMap((w) => Object.entries(w.pictures ?? {}).map(([name, p]) => [`${w.id}/${name}`, p.file] as const));

/** Three lessons that were written by hand, so that nobody starts with an empty shelf. */
export async function addExamples(): Promise<void> {
  for (const [i, w] of WRITTEN.entries()) {
    const lesson = build(w);
    lesson.created = lesson.updated = Date.now() - i;
    for (const [name, p] of Object.entries(w.pictures ?? {})) {
      const blob = await (await fetch(p.file)).blob();
      const src = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      });
      await store.savePicture(`${w.id}/${name}`, src);
    }
    await store.save(lesson);
  }
}
