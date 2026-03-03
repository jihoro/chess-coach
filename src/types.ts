export interface Env {
  AI: Ai;
  CHESS_GAME: DurableObjectNamespace;
}

export interface AnalyzeRequest {
  fen: string;
  pgn?: string;
  evaluation?: number;
  bestLine?: string[];
  depth?: number;
}

export interface CompareMoveRequest {
  fen: string;
  pgn?: string;
  moves: {
    move: string;
    evaluation: number;
    bestLine?: string[];
  }[];
}

export interface BestMoveRequest {
  fen: string;
  pgn?: string;
  bestMove: string;
  evaluation: number;
  bestLine?: string[];
  depth?: number;
}

export interface OpponentAnalysisRequest {
  pgn: string;
  blunders: {
    moveNumber: number;
    move: string;
    evaluation: number;
    bestMove: string;
    bestEvaluation: number;
  }[];
}

export interface CoachingCreateRequest {
  playerColor: "w" | "b";
  difficulty: number;
}

export interface CoachingMoveRequest {
  playerMove: string;
  botMove?: string;
  fen: string;
  pgn: string;
  evaluation?: number;
  moveNumber: number;
}

export interface CoachingHintRequest {
  fen: string;
  pgn: string;
  evaluation?: number;
  topMoves?: { move: string; evaluation: number }[];
}

export interface CoachingExplainRequest {
  fen: string;
  pgn: string;
  evaluation?: number;
  bestMove?: string;
  bestMoveEval?: number;
}

export interface GameState {
  fen: string;
  pgn: string;
  playerColor: "w" | "b";
  difficulty: number;
  moveHistory: { move: string; fen: string; evaluation?: number }[];
  conversationHistory: { role: string; content: string }[];
  createdAt: number;
}
