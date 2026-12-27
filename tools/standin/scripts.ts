/** What the stand-in answers. Written by hand: it shows how the program behaves, not how good the model is. */
export const OPENING = `@panel "Why the sky is blue"
> Sunlight looks white, but it is really every colour travelling together.
@note "Sunlight: all colours mixed"
> On its way to your eye it has to get through the air.
@diagram way 3x2
@node sun "Sun" 1,1 icon:sun turmeric
@node air "Air molecules" 2,1 cloud peacock
@node eye "Your eye" 3,2 icon:eye ink
@edge sun air "white light"
> Air is made of tiny molecules, and they push light sideways. We call that scattering.
@heading "Scattering" peacock
@underline air
> Blue light is pushed around far more than red, so it reaches you from every part of the sky.
@edge air eye "blue, from everywhere" peacock
@bullet "Blue: short wave, scattered a lot" peacock
@bullet "Red: long wave, goes nearly straight" sindoor
@ask "Is it the why that interests you, or how strong the effect is?"
`;

export const MEET = `> Good, let me go through it.
@ask "While I read: do you need it for an exam, or are you curious?"
`;
export const MEANWHILE = `> Then I will look for the parts that matter for that.
`;
export const STEER = `> Good, then we go one step deeper.
`;

export const SECTIONS = [
  `@panel "How strong is the effect?"
> There is a neat rule behind it. Halve the wavelength, and scattering grows sixteen times.
@math "\\text{scattering} \\propto \\frac{1}{\\lambda^4}"
> Look how steeply it falls from blue on the left to red on the right.
@plot "(400/x)^4" 400..700 "scattering by wavelength (nm)" peacock
> So small differences in colour become big differences in the sky.
@note "Small change, big effect" turmeric
@sketch prism "a glass prism splitting white light, labelled"
`,
  `@panel "Then why is a sunset red?"
> Now use the same idea for the evening. The sun is low, so its light crosses much more air.
@table When | Way through air | What is left
@row Noon | short | almost all colours
@row Sunset | about 38 times longer | mostly red
> By the time it reaches you, the blue has been scattered away to somebody else's sky.
@note "At sunset the blue is lost on the way"
@picture evening "sunset" "Evening light: mostly red is left"
@ask "Violet has an even shorter wave than blue. So why is the sky not violet?"
`,
];

export const INTERRUPTION = `> Good question. Look at the molecules here again.
@circle air
> The light does not lose its colour. It only changes its direction.
@note "Scattering changes direction, not colour" leaf
`;

export const REPLY = `> Yes, that is the right thought. Our eyes are much less sensitive to violet.
@panel "Why not violet?"
@note "Our eyes see blue better than violet" leaf
> And the sun sends out less violet to begin with.
@bullet "Less violet in sunlight" jamun
`;

export const PLAN = {
  title: "Why the sky is blue",
  sections: [
    { title: "How strong is the effect?", goal: "Explain how scattering depends on wavelength", draw: "a graph of one over wavelength to the fourth", look: "intensity wavelength fourth power" },
    { title: "Then why is a sunset red?", goal: "Use the idea for the evening sky", draw: "a table comparing noon and sunset", look: "sunset evening light" },
  ],
  misunderstanding: "That the sky reflects the sea",
  skill: "explain-a-process",
  worked: "",
};

/** Answers in a fixed shape, by the name of the shape. */
export const SHAPES: Record<string, unknown> = {
  lesson_plan: PLAN,
  sketch: {
    shapes: [
      { kind: "area", points: [[290, 70], [410, 290], [170, 290]], pen: "peacock", text: "" },
      { kind: "line", points: [[30, 210], [225, 190]], pen: "ink", text: "" },
      { kind: "line", points: [[348, 180], [540, 250]], pen: "sindoor", text: "" },
      { kind: "line", points: [[352, 188], [530, 300]], pen: "leaf", text: "" },
      { kind: "line", points: [[356, 196], [510, 345]], pen: "jamun", text: "" },
      { kind: "label", points: [[20, 160], [90, 204]], pen: "ink", text: "White light" },
      { kind: "label", points: [[440, 180], [480, 228]], pen: "sindoor", text: "Red bends least" },
      { kind: "label", points: [[330, 372], [500, 334]], pen: "jamun", text: "Violet bends most" },
    ],
  },
  notes: {
    summary: "Sunlight holds all colours. Air scatters the short blue waves far more than the long red ones, so blue reaches us from the whole sky.",
    sections: [
      { title: "Why the sky is blue", beat: 0, paragraphs: [{ text: "On its way to the eye, light meets molecules that are much smaller than its wavelength. They send it off in all directions.", beat: 2 }], points: ["Scattering changes the direction, not the colour", "Blue is scattered far more than red"] },
      { title: "How strong is the effect?", beat: 5, paragraphs: [{ text: "The strength goes with $\\frac{1}{\\lambda^4}$. Half the wavelength means sixteen times the scattering.", beat: 5 }], points: ["$\\text{scattering} \\propto \\frac{1}{\\lambda^4}$"] },
      { title: "Then why is a sunset red?", beat: 8, paragraphs: [{ text: "In the evening the light crosses about 38 times more air. The blue is lost on the way, and mostly red is left.", beat: 8 }], points: [] },
    ],
    confused: "The sky does not reflect the sea. The colour is made in the air itself.",
  },
  cards: {
    cards: [
      { kind: "board", front: "What pushes the light sideways on its way?", back: "Air molecules", beat: 2, doodle: "wind" },
      { kind: "gap", front: "Halve the wavelength, and scattering grows ___ times.", back: "sixteen", beat: 5, doodle: "wave" },
      { kind: "question", front: "Why is the sun red in the evening?", back: "Its light crosses much more air, and the blue is scattered away before it arrives.", beat: 8, doodle: "sun" },
      { kind: "question", front: "Does scattering change the colour of a single ray?", back: "No. It only changes the direction.", beat: 2, doodle: "prism" },
    ],
  },
  quiz: {
    items: [
      { kind: "choice", question: "What would the sky look like without air?", options: ["Blue, only darker", "Black, even by day", "White", "Red"], answer: 1, why: "Without molecules nothing sends light sideways.", wrong: ["There would be no scattering at all, so no blue is left.", "", "White needs all colours to reach you from the sky.", "Red belongs to a long way through air."], beat: 2, doodle: "star" },
      { kind: "truth", question: "The sky is blue because it reflects the sea.", options: ["True", "False"], answer: 1, why: "The colour is made in the air itself. It is just as blue over a desert.", wrong: ["Then the sky over a desert would not be blue.", ""], beat: 3, doodle: "wave" },
      { kind: "order", question: "Put the way of the light in order.", options: ["White light leaves the sun", "It meets molecules in the air", "Blue is sent in all directions", "Blue reaches your eye from everywhere"], answer: 0, why: "First the mixture, then the meeting, then the spreading.", wrong: [], beat: 3, doodle: "eye" },
      { kind: "choice", question: "Halving the wavelength makes scattering", options: ["2 times stronger", "4 times stronger", "16 times stronger", "weaker"], answer: 2, why: "It goes with the fourth power, and two to the fourth is sixteen.", wrong: ["That would be the first power.", "That would be the square.", "", "Shorter waves are scattered more."], beat: 5, doodle: "wave" },
    ],
  },
  podcast: {
    lines: Array.from({ length: 6 }, (_, i) => [
      { who: "A", text: ["So picture a crowded market, and you throw in a handful of marbles and one big football.", "The marbles are the blue light. They bounce off everybody.", "And in the evening the market is forty times longer."][i % 3]! },
      { who: "B", text: ["And the football just rolls through?", "Wait, so the blue light gets destroyed on the way?", "Then only the football comes out at the far end. That is the red sun!"][i % 3]! },
    ]).flat(),
  },
};

export const PAGES = [
  { page: 1, title: "Light in the atmosphere", text: "Rayleigh scattering describes how particles much smaller than the wavelength scatter light. It was explained by Lord Rayleigh in 1871." },
  { page: 2, title: "Results", text: "The measured intensity at 400 nm was 9.4 times the intensity at 700 nm. This agrees with the inverse fourth power within three percent." },
];
