import { Hono } from "hono";
import {
  Env,
  CoachingCreateRequest,
  CoachingMoveRequest,
  CoachingHintRequest,
  CoachingExplainRequest,
  GameState,
} from "../types";
import {
  SYSTEM_PROMPT,
  coachingHintPrompt,
  coachingExplainPrompt,
} from "../ai/prompts";

const app = new Hono<{ Bindings: Env }>();

function getGameDO(c: { env: Env; req: { param: (k: string) => string } }, id?: string) {
  const gameId = id || c.req.param("id");
  const doId = c.env.CHESS_GAME.idFromString(gameId);
  return c.env.CHESS_GAME.get(doId);
}

app.post("/create", async (c) => {
  const body = await c.req.json<CoachingCreateRequest>();
  const id = c.env.CHESS_GAME.newUniqueId();
  const stub = c.env.CHESS_GAME.get(id);

  const res = await stub.fetch(new Request("https://do/create", {
    method: "POST",
    body: JSON.stringify(body),
  }));

  const state = await res.json<GameState>();
  return c.json({ id: id.toString(), ...state });
});

app.get("/:id/state", async (c) => {
  const stub = getGameDO(c);
  const res = await stub.fetch(new Request("https://do/state"));
  if (!res.ok) return c.json({ error: "Game not found" }, 404);
  const state = await res.json<GameState>();
  return c.json(state);
});

app.post("/:id/move", async (c) => {
  const body = await c.req.json<CoachingMoveRequest>();
  const stub = getGameDO(c);

  await stub.fetch(new Request("https://do/move", {
    method: "POST",
    body: JSON.stringify({
      move: body.playerMove,
      fen: body.fen,
      pgn: body.pgn,
      evaluation: body.evaluation,
    }),
  }));

  return c.json({ ok: true });
});

app.post("/:id/hint", async (c) => {
  const body = await c.req.json<CoachingHintRequest>();
  const stub = getGameDO(c);

  const stateRes = await stub.fetch(new Request("https://do/state"));
  const state = await stateRes.json<GameState>();

  const userPrompt = coachingHintPrompt(body.fen, body.pgn, state.playerColor, body.topMoves);

  const messages: { role: string; content: string }[] = [
    { role: "system", content: SYSTEM_PROMPT + "\n\nYou are in coaching mode. Give helpful hints WITHOUT revealing the exact move." },
  ];
  const recentConvo = state.conversationHistory.slice(-12);
  for (const msg of recentConvo) {
    messages.push(msg);
  }
  messages.push({ role: "user", content: userPrompt });

  const aiResponse = await c.env.AI.run("@cf/openai/gpt-oss-20b", {
    messages,
    max_tokens: 512,
    temperature: 0.5,
  });

  const hintResult = aiResponse as any;
  const hint = hintResult.response || hintResult.choices?.[0]?.message?.content || "";

  await stub.fetch(new Request("https://do/conversation", {
    method: "POST",
    body: JSON.stringify({ role: "assistant", content: `[Hint] ${hint}` }),
  }));

  return c.json({ hint });
});

app.post("/:id/explain", async (c) => {
  const body = await c.req.json<CoachingExplainRequest>();
  const stub = getGameDO(c);

  const stateRes = await stub.fetch(new Request("https://do/state"));
  const state = await stateRes.json<GameState>();

  const userPrompt = coachingExplainPrompt(body.fen, body.pgn, state.playerColor, body.evaluation, body.bestMove, body.bestMoveEval);

  const messages: { role: string; content: string }[] = [
    { role: "system", content: SYSTEM_PROMPT + "\n\nYou are in coaching mode. Explain positions clearly for a learning player." },
  ];
  const recentConvo = state.conversationHistory.slice(-12);
  for (const msg of recentConvo) {
    messages.push(msg);
  }
  messages.push({ role: "user", content: userPrompt });

  const aiResponse = await c.env.AI.run("@cf/openai/gpt-oss-20b", {
    messages,
    max_tokens: 4096,
    temperature: 0.5,
  });

  const explainResult = aiResponse as any;
  const explanation = explainResult.response || explainResult.choices?.[0]?.message?.content || explainResult.output_text || "";

  await stub.fetch(new Request("https://do/conversation", {
    method: "POST",
    body: JSON.stringify({ role: "assistant", content: `[Explanation] ${explanation}` }),
  }));

  return c.json({ explanation, _debug: aiResponse });
});

export default app;
