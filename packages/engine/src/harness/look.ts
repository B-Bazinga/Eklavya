import { post, type Route } from "../sarvam/route";

/** Says what the student drew or brought, for the teacher. */
export async function look(route: Route, picture: string, lesson: string, signal: AbortSignal, brought = false): Promise<string> {
  const res = await post(route, "/v2/chat/completions", {
    model: "glm5.3-flash", max_tokens: 1500, temperature: 0.2, reasoning_effort: "low",
    messages: [{
      role: "user",
      content: [
        { type: "text", text: brought ? "A student shows this picture to a teacher. Say in at most four plain sentences what it shows, with the names of its parts and any words or numbers in it. Only describe it." : `In a lesson about "${lesson}" a student drew this on the board by hand. Say in one plain sentence what it shows, with any words or formulas in it. Only describe it.` },
        { type: "image_url", image_url: { url: picture } },
      ],
    }],
  }, signal);
  const { choices } = await res.json() as { choices?: { message?: { content?: string | null } }[] };
  return (choices?.[0]?.message?.content ?? "").trim().slice(0, brought ? 900 : 400);
}
