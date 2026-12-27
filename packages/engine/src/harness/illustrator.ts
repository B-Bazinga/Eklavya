import { ISO_SCHEMA, drawIso, type IsoScene } from "../board/iso";
import { RESERVE, askJson, type Usage } from "../sarvam/chat";
import type { Route } from "../sarvam/route";

/** A figure that was made for the lesson. */
export type Made = { src: string; w: number; h: number };

const SYSTEM = `You build isometric figures for school lessons out of solid parts. You only say which part stands where; a program draws them.
Space: x runs to the lower right, y to the lower left, z is up, the floor is z = 0. Things with larger x, y or z are nearer to the viewer and cover what is behind them. Keep everything between 0 and 200.
at: [x, y, z], the back lower corner of the part. size: [width along x, depth along y, height].
Solids: box, cylinder, cone, ball, roof.
pipe: a round tube, wire, rope or rod. at is its start, to is the list of its next points, size is [radius]; 1 for a wire, 3 for a tube, 6 for a duct.
arrow: something that moves or acts. at is its start, to is the list of its next points. It must begin and end next to the parts it is about, and point the true way.
Ready things: house, tree, cloud, sun, mountain, battery, bulb, beaker and flask (glass with liquid in the colour of its tone), flame, wheel (an upright disc that turns, axle along y; size [diameter, thickness, diameter]; for pulleys and tyres), factory, person, gear.
to: only for pipe and arrow, else [].
tone: paper for frames and housings, glass for what one looks through, water for water, ink for dark metal, and one colour for each meaning: peacock, leaf, turmeric, sindoor, jamun. Mostly paper; colour only for what the lesson is about.
label: the name of the part in ${"LANGUAGE"}, at most 4 words. Label the 3 to 9 parts that matter, "" for the others.
How to build well: begin with a flat base plate as a box about 180 x 140 x 6 in paper, or in leaf or water for a landscape, and stand things on it (z = 6). Parts that belong together touch. Nothing floats without a stand, except clouds and the sun. Leave space between things, so that nothing important is hidden: small things in front (large x and y), tall things behind. A thing is made of several solids: a lamp is a foot, a rod and a shade. Use 8 to 35 parts. A rope over a pulley comes up on one side of the wheel, goes over its top and down on the other side. Get the physics right.

Example, "an electric circuit with a battery, a switch and a bulb":
{"parts":[
{"part":"box","at":[0,0,0],"size":[180,140,6],"to":[],"tone":"paper","label":""},
{"part":"battery","at":[20,90,6],"size":[26,26,56],"to":[],"tone":"turmeric","label":"Battery"},
{"part":"box","at":[70,20,6],"size":[36,24,8],"to":[],"tone":"paper","label":""},
{"part":"pipe","at":[76,32,18],"size":[2],"to":[[100,32,24]],"tone":"sindoor","label":"Switch"},
{"part":"cylinder","at":[136,84,6],"size":[30,30,8],"to":[],"tone":"ink","label":""},
{"part":"bulb","at":[138,86,14],"size":[26,26,44],"to":[],"tone":"turmeric","label":"Bulb"},
{"part":"pipe","at":[33,103,62],"size":[1.2],"to":[[33,32,62],[33,32,10],[72,32,10]],"tone":"peacock","label":"Wire"},
{"part":"pipe","at":[104,32,10],"size":[1.2],"to":[[151,32,10],[151,86,10]],"tone":"peacock","label":""},
{"part":"pipe","at":[151,114,10],"size":[1.2],"to":[[151,128,10],[33,128,10],[33,116,10]],"tone":"peacock","label":""},
{"part":"arrow","at":[60,46,8],"size":[],"to":[[130,46,8]],"tone":"sindoor","label":"Current"}
]}`;

/** Builds an isometric figure of something that cannot be found, or that has to be shown in exactly this way. */
export async function illustrate(route: Route, brief: string, lesson: string, signal: AbortSignal, onUsage: (u: Usage) => void, language = "English"): Promise<Made> {
  const scene = await askJson<IsoScene>(route, {
    model: RESERVE, name: "figure", schema: ISO_SCHEMA, effort: "low", maxTokens: 7000, signal, onUsage,
    messages: [
      { role: "system", content: SYSTEM.replace("LANGUAGE", language) },
      { role: "user", content: `Lesson: ${lesson}\nBuild: ${brief}` },
    ],
  });
  const made = drawIso(scene);
  if (!made) throw new Error("Empty figure");
  return { src: `data:image/svg+xml,${encodeURIComponent(made.svg)}`, w: made.w, h: made.h };
}
