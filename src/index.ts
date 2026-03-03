import { Hono } from "hono";
import { cors } from "hono/cors";
import { Env } from "./types";
import analyzeApp from "./api/analyze";
import compareApp from "./api/compare";
import bestMoveApp from "./api/best-move";
import opponentApp from "./api/opponent";
import coachingApp from "./api/coaching";

export { ChessGame } from "./durable-objects/chess-game";

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", cors());

app.route("/api/analyze", analyzeApp);
app.route("/api/compare", compareApp);
app.route("/api/best-move", bestMoveApp);
app.route("/api/opponent", opponentApp);
app.route("/api/coaching", coachingApp);

app.get("/api/health", (c) => c.json({ status: "ok" }));

export default app;
