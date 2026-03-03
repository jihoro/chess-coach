import { Hono } from "hono";
import { Env, BestMoveRequest } from "../types";
import { SYSTEM_PROMPT, bestMovePrompt } from "../ai/prompts";

const app = new Hono<{ Bindings: Env }>();

app.post("/", async (c) => {
  const body = await c.req.json<BestMoveRequest>();
  if (!body.fen || !body.bestMove) {
    return c.json({ error: "FEN and bestMove are required" }, 400);
  }

  const userPrompt = bestMovePrompt(body.fen, body.bestMove, body.evaluation, body.bestLine, body.pgn);

  const response = await c.env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    max_tokens: 1024,
    temperature: 0.4,
  });

  return c.json({ analysis: (response as { response: string }).response });
});

export default app;
