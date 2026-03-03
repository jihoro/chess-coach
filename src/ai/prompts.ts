export const SYSTEM_PROMPT = `You are an expert chess coach and analyst. You have deep knowledge of chess strategy, tactics, openings, endgames, and positional play. You explain concepts clearly for players of all levels. When analyzing positions, you consider:
- Material balance
- King safety
- Pawn structure
- Piece activity and coordination
- Center control
- Development
- Tactical motifs (pins, forks, skewers, discovered attacks, etc.)
- Strategic themes

Use standard algebraic notation for moves. Be concise but insightful. Format your responses with clear structure.`;

export function analyzePrompt(fen: string, pgn?: string, evaluation?: number, bestLine?: string[]): string {
  let prompt = `Analyze this chess position:\n\nFEN: ${fen}`;
  if (pgn) prompt += `\nGame so far (PGN): ${pgn}`;
  if (evaluation !== undefined) prompt += `\nEngine evaluation: ${evaluation > 0 ? "+" : ""}${evaluation.toFixed(2)} (positive = white advantage)`;
  if (bestLine?.length) prompt += `\nEngine's best line: ${bestLine.join(" ")}`;
  prompt += `\n\nProvide a concise analysis covering:
1. **Position Assessment** - Who stands better and why
2. **Key Themes** - What strategic/tactical ideas are present
3. **Plans** - What should each side be looking to do
4. **Critical Squares/Pieces** - Which pieces or squares matter most right now`;
  return prompt;
}

export function compareMovePrompt(fen: string, moves: { move: string; evaluation: number; bestLine?: string[] }[], pgn?: string): string {
  let prompt = `Compare these candidate moves in this position:\n\nFEN: ${fen}`;
  if (pgn) prompt += `\nGame so far: ${pgn}`;
  prompt += "\n\nMoves to compare:";
  for (const m of moves) {
    prompt += `\n- **${m.move}** (eval: ${m.evaluation > 0 ? "+" : ""}${m.evaluation.toFixed(2)})`;
    if (m.bestLine?.length) prompt += ` ��� ${m.bestLine.join(" ")}`;
  }
  prompt += `\n\nFor each move, explain:
1. The strategic idea behind it
2. Pros and cons
3. What type of game it leads to

Then give your recommendation on which move is best and why, considering both the engine evaluation and practical playability.`;
  return prompt;
}

export function bestMovePrompt(fen: string, bestMove: string, evaluation: number, bestLine?: string[], pgn?: string): string {
  let prompt = `Explain why this is the best move in the position:\n\nFEN: ${fen}`;
  if (pgn) prompt += `\nGame so far: ${pgn}`;
  prompt += `\nBest move: **${bestMove}**`;
  prompt += `\nEvaluation: ${evaluation > 0 ? "+" : ""}${evaluation.toFixed(2)}`;
  if (bestLine?.length) prompt += `\nBest continuation: ${bestLine.join(" ")}`;
  prompt += `\n\nExplain:
1. What this move accomplishes tactically and strategically
2. Why alternatives are worse
3. What the opponent should watch out for after this move`;
  return prompt;
}

export function opponentAnalysisPrompt(pgn: string, blunders: { moveNumber: number; move: string; evaluation: number; bestMove: string; bestEvaluation: number }[]): string {
  let prompt = `Analyze the opponent's mistakes in this game:\n\nPGN: ${pgn}\n\nKey mistakes:`;
  for (const b of blunders) {
    const evalDiff = Math.abs(b.bestEvaluation - b.evaluation);
    const severity = evalDiff > 3 ? "BLUNDER" : evalDiff > 1.5 ? "MISTAKE" : "INACCURACY";
    prompt += `\n- Move ${b.moveNumber}: Played **${b.move}** (eval: ${b.evaluation > 0 ? "+" : ""}${b.evaluation.toFixed(2)}) — ${severity}`;
    prompt += `\n  Should have played: **${b.bestMove}** (eval: ${b.bestEvaluation > 0 ? "+" : ""}${b.bestEvaluation.toFixed(2)})`;
  }
  prompt += `\n\nFor each mistake:
1. Explain what was wrong with the move played
2. Explain why the better move was superior
3. What pattern or principle the opponent missed

End with a summary of the opponent's weaknesses and what they should study.`;
  return prompt;
}

export function coachingMovePrompt(
  pgn: string,
  playerMove: string,
  evaluation: number | undefined,
  playerColor: "w" | "b",
  moveNumber: number
): string {
  const side = playerColor === "w" ? "White" : "Black";
  let prompt = `The student is playing ${side}. They just played move ${moveNumber}: **${playerMove}**.\n\nGame so far: ${pgn}`;
  if (evaluation !== undefined) prompt += `\nPosition evaluation after their move: ${evaluation > 0 ? "+" : ""}${evaluation.toFixed(2)}`;
  prompt += `\n\nGive brief, encouraging coaching feedback on their move (2-3 sentences). If it was a good move, praise the idea behind it. If it was questionable, gently point out what to consider without being discouraging. Don't reveal the best move directly.`;
  return prompt;
}

export function coachingHintPrompt(
  fen: string,
  pgn: string,
  playerColor: "w" | "b",
  topMoves?: { move: string; evaluation: number }[]
): string {
  const side = playerColor === "w" ? "White" : "Black";
  let prompt = `The student is playing ${side} and needs a hint.\n\nFEN: ${fen}\nGame so far: ${pgn}`;
  if (topMoves?.length) {
    prompt += "\n\n(For your reference only — DO NOT reveal these moves directly)";
    prompt += `\nTop engine moves: ${topMoves.map((m) => `${m.move} (${m.evaluation > 0 ? "+" : ""}${m.evaluation.toFixed(2)})`).join(", ")}`;
  }
  prompt += `\n\nGive a helpful hint that guides the student toward finding a good move WITHOUT telling them the exact move. Focus on:
- What area of the board to look at
- What tactical or strategic theme is relevant
- What piece might be underutilized or what weakness to target

Keep it to 2-3 sentences. Be encouraging.`;
  return prompt;
}

export function coachingExplainPrompt(fen: string, pgn: string, playerColor: "w" | "b", evaluation?: number, bestMove?: string, bestMoveEval?: number): string {
  const side = playerColor === "w" ? "White" : "Black";
  let prompt = `The student is playing ${side}.\n\nFEN: ${fen}\nGame so far: ${pgn}`;
  if (evaluation !== undefined) prompt += `\nEngine evaluation: ${evaluation > 0 ? "+" : ""}${evaluation.toFixed(2)}`;

  if (bestMove) {
    prompt += `\nBest move: **${bestMove}**`;
    if (bestMoveEval !== undefined) prompt += ` (eval: ${bestMoveEval > 0 ? "+" : ""}${bestMoveEval.toFixed(2)})`;
    prompt += `\n\nBriefly explain what **${bestMove}** does and why it's better than the obvious alternatives. 2-3 sentences max.`;
  } else {
    prompt += `\n\nBriefly explain who's better and what ${side} should focus on next. 2-3 sentences max.`;
  }

  return prompt;
}
