import { Hono } from "hono";
import { Env, OpponentAnalysisRequest } from "../types";
import { SYSTEM_PROMPT, opponentAnalysisPrompt } from "../ai/prompts";

const app = new Hono<{ Bindings: Env }>();

app.post("/", async (c) => {
  const body = await c.req.json<OpponentAnalysisRequest>();
  if (!body.pgn || !body.blunders?.length) {
    return c.json({ error: "PGN and blunders are required" }, 400);
  }

  const userPrompt = opponentAnalysisPrompt(body.pgn, body.blunders);

  const response = await c.env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    max_tokens: 2000,
    temperature: 0.4,
  });

  return c.json({ analysis: (response as { response: string }).response });
});

export default app;
