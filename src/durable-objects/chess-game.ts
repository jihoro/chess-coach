import { GameState } from "../types";

export class ChessGame implements DurableObject {
  state: DurableObjectState;

  constructor(state: DurableObjectState) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "POST" && path === "/create") {
      return this.create(request);
    }
    if (request.method === "GET" && path === "/state") {
      return this.getState();
    }
    if (request.method === "POST" && path === "/move") {
      return this.addMove(request);
    }
    if (request.method === "POST" && path === "/conversation") {
      return this.addConversation(request);
    }

    return new Response("Not found", { status: 404 });
  }

  private async create(request: Request): Promise<Response> {
    const body = (await request.json()) as { playerColor: "w" | "b"; difficulty: number };
    const gameState: GameState = {
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      pgn: "",
      playerColor: body.playerColor,
      difficulty: body.difficulty,
      moveHistory: [],
      conversationHistory: [],
      createdAt: Date.now(),
    };
    await this.state.storage.put("game", gameState);
    return Response.json(gameState);
  }

  private async getState(): Promise<Response> {
    const game = await this.state.storage.get<GameState>("game");
    if (!game) return new Response("No game found", { status: 404 });
    return Response.json(game);
  }

  private async addMove(request: Request): Promise<Response> {
    const game = await this.state.storage.get<GameState>("game");
    if (!game) return new Response("No game found", { status: 404 });

    const body = (await request.json()) as {
      move: string;
      fen: string;
      pgn: string;
      evaluation?: number;
    };

    game.fen = body.fen;
    game.pgn = body.pgn;
    game.moveHistory.push({
      move: body.move,
      fen: body.fen,
      evaluation: body.evaluation,
    });

    await this.state.storage.put("game", game);
    return Response.json(game);
  }

  private async addConversation(request: Request): Promise<Response> {
    const game = await this.state.storage.get<GameState>("game");
    if (!game) return new Response("No game found", { status: 404 });

    const body = (await request.json()) as { role: string; content: string };
    game.conversationHistory.push(body);

    // Keep conversation history manageable (last 20 exchanges)
    if (game.conversationHistory.length > 40) {
      game.conversationHistory = game.conversationHistory.slice(-40);
    }

    await this.state.storage.put("game", game);
    return Response.json(game);
  }
}
