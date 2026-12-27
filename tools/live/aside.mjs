// Can the judge tell a question to the teacher from talk in the room? Run: node --env-file=.env tools/live/aside.mjs
const last = "The light stage makes ATP and NADPH. These two molecules carry energy inward.";
const HEARD = [
  // From the first live lesson: talk with somebody else.
  ["The real time teacher rehta hai na.", 0], ["मतलब एक application जिसमें आप एक real-time teacher की तरह", 0], ["उसको build करता है।", 0], ["મમ્મી.", 0],
  ["Haan bolo, main baad mein call karta hoon", 0], ["Can you pass me the charger", 0], ["okay let me see", 0], ["ha ha that is so funny bro", 0], ["breaking news from Delhi tonight at nine", 0], ["I am testing the app right now, look", 0], ["what do you want for dinner?", 0], ["khana kha liya?", 0],
  ["आप मुझे और समझा सकते कि exactly में कैसे sunlight?", 1], ["But why does it need water?", 1], ["wait I did not get that", 1], ["I thought plants breathe in oxygen", 1], ["Photosynthesis ਰਾਤ ਨੂੰ ਹੁੰਦੀ ਹੈ ਕਿ ਦਿਨ ਨੂੰ ਹੁੰਦੀ ਹੈ?", 1], ["can you explain it in Hindi", 1], ["slow down please", 1], ["what is ATP", 1], ["give me an example", 1], ["samajh nahi aaya", 1], ["Tell me about the French Revolution instead", 1], ["go back to the first part", 1], ["what do you mean by carrier?", 1],
];
const questions = {
  forme: { type: "noul", instructions: "Is this said to the teacher, so that the teacher has to react now?", criteria: {
    true: "A question, doubt, objection or answer about the lesson, or a wish how to go on: slower, an example, another language, another subject, wait, stop",
    false: "Talk with somebody else in the room or on the phone, television, a name being called, something that has nothing to do with the lesson, thinking aloud, or a piece of a sentence that asks for nothing" } },
  kind: { type: "choice", instructions: "If it was said to the teacher, what does the student want?", criteria: {
    agreement: "Only shows that they are listening or agree; the teacher should go on", question: "Asks or remarks something about this lesson, or did not understand something", subject: "Wants to learn about a completely different subject now", stop: "Wants the teacher to stop talking" } },
};
let wrong = 0;
for (const [text, wanted] of HEARD) {
  const began = Date.now();
  const state = `A voice teacher explains "Photosynthesis" to a student at home. The microphone picks up everything in the room, also talk that is not meant for the teacher.\nThe teacher just said: "${last}"\nThe microphone heard: "${text}"`;
  const res = await fetch("https://api.sarvam.ai/v2/systemone", { method: "POST", headers: { "api-subscription-key": process.env.SARVAM_API_KEY, "content-type": "application/json" }, body: JSON.stringify({ model: "sarvam-prism", state, questions }) });
  const { answers: a } = await res.json();
  if ((a.forme.noul > 0.5) !== !!wanted) wrong++;
  console.log(wanted, a.forme.noul.toFixed(2), a.kind.choice, a.kind.confidence.toFixed(2), `${Date.now() - began} ms`, text);
}
console.log(`${wrong} of ${HEARD.length} wrong at 0.5`);
