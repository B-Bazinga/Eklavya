import { post, type Route } from "../sarvam/route";

/** Says in one sentence what the student drew, for the teacher. */
export async function look(route: Route, picture: string, lesson: string, signal: AbortSignal): Promise<string> {
  const res = await post(route, "/v2/chat/completions", {
    model: "glm5.3-flash", max_tokens: 1500, temperature: 0.2, reasoning_effort: "low",
    messages: [{
      role: "user",
      content: [
        { type: "text", text: `In a lesson about "${lesson}" a student drew this on the board by hand. Say in one plain sentence what it shows, with any words or formulas in it. Only describe it.` },
        { type: "image_url", image_url: { url: picture } },
      ],
    }],
  }, signal);
  const { choices } = await res.json() as { choices?: { message?: { content?: string | null } }[] };
  return (choices?.[0]?.message?.content ?? "").trim().slice(0, 400);
}
