/** What the stand-in answers. Written by hand: it shows how the program behaves, not how good the model is. */
export const OPENING = `@panel "Why the sky is blue"
> Sunlight looks white, but it is really every colour travelling together.
@note "Sunlight: all colours mixed"
> On its way to your eye it has to get through the air.
@diagram way 3x2
@node sun "Sun" 1,1 circle turmeric
@node air "Air molecules" 2,1 round peacock
@node eye "Your eye" 3,2 circle ink
@edge sun air "white light"
> Air is made of tiny molecules, and they push light sideways. We call that scattering.
@heading "Scattering" peacock
@underline air
> Blue light is pushed around far more than red, so it reaches you from every part of the sky.
@edge air eye "blue, from everywhere" peacock
@bullet "Blue: short wave, scattered a lot" peacock
@bullet "Red: long wave, goes nearly straight" sindoor
`;

export const SECTIONS = [
  `@panel "How strong is the effect?"
> There is a neat rule behind it. Halve the wavelength, and scattering grows sixteen times.
@math "\\text{scattering} \\propto \\frac{1}{\\lambda^4}"
> Look how steeply it falls from blue on the left to red on the right.
@plot "(400/x)^4" 400..700 "scattering by wavelength (nm)" peacock
> So small differences in colour become big differences in the sky.
@note "Small change, big effect" turmeric
`,
  `@panel "Then why is a sunset red?"
> Now use the same idea for the evening. The sun is low, so its light crosses much more air.
@table When | Way through air | What is left
@row Noon | short | almost all colours
@row Sunset | about 38 times longer | mostly red
> By the time it reaches you, the blue has been scattered away to somebody else's sky.
@note "At sunset the blue is lost on the way"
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
    { title: "How strong is the effect?", goal: "Explain how scattering depends on wavelength", draw: "a graph of one over wavelength to the fourth" },
    { title: "Then why is a sunset red?", goal: "Use the idea for the evening sky", draw: "a table comparing noon and sunset" },
  ],
  misunderstanding: "That the sky reflects the sea",
  skill: "explain-a-process",
};
