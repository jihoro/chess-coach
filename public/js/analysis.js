import { api } from "./api.js";
import { Chess } from "./board.js";

export class AnalysisMode {
  constructor(board, engine, ui) {
    this.board = board;
    this.engine = engine;
    this.ui = ui;
    this.compareMoves = [];
    this.isComparing = false;
    this.blunders = [];
    this.setupListeners();
  }

  setupListeners() {
    document.getElementById("btn-analyze").addEventListener("click", () => this.analyze());
    document.getElementById("btn-best-move").addEventListener("click", () => this.bestMove());
    document.getElementById("btn-compare").addEventListener("click", () => this.startCompare());
    document.getElementById("btn-opponent").addEventListener("click", () => this.opponentAnalysis());
    document.getElementById("btn-load-pgn").addEventListener("click", () => this.loadPgn());
    document.getElementById("btn-load-fen").addEventListener("click", () => this.loadFen());
    document.getElementById("btn-run-compare").addEventListener("click", () => this.runCompare());
    document.getElementById("btn-cancel-compare").addEventListener("click", () => this.cancelCompare());
  }

  activate() {
    if (!this.board.isViewingHistory()) {
      this.board.enableFreeInput();
    }
  }

  deactivate() {
    this.board.disableInput();
    this.cancelCompare();
  }

  async analyze() {
    const fen = this.board.isViewingHistory() ? this.board.getViewFen() : this.board.getFen();
    this.ui.showLoading();

    try {
      const evalResult = await this.engine.evaluate(fen, { depth: 18 });
      const turn = fen.split(" ")[1];
      this.ui.updateEval(evalResult.lines[0]?.evaluation || 0, turn);

      const result = await api.analyze({
        fen,
        pgn: this.board.getPgn() || undefined,
        evaluation: evalResult.lines[0]?.evaluation,
        bestLine: evalResult.lines[0]?.pv?.slice(0, 5),
        depth: evalResult.lines[0]?.depth,
      });

      if (evalResult.bestMove) {
        this.board.clearArrows();
        this.board.drawMoveArrow(evalResult.bestMove);
      }

      this.ui.showAnalysis(result.analysis);
    } catch (err) {
      this.ui.showAnalysis(`Error: ${err.message}`);
    } finally {
      this.ui.hideLoading();
    }
  }

  async bestMove() {
    const fen = this.board.isViewingHistory() ? this.board.getViewFen() : this.board.getFen();
    this.ui.showLoading();

    try {
      const evalResult = await this.engine.evaluate(fen, { depth: 20 });
      if (!evalResult.bestMove) {
        this.ui.showAnalysis("No moves available in this position.");
        return;
      }

      const turn = fen.split(" ")[1];
      this.ui.updateEval(evalResult.lines[0]?.evaluation || 0, turn);
      this.board.clearArrows();
      this.board.drawMoveArrow(evalResult.bestMove);

      const bestLine = evalResult.lines[0];
      const result = await api.bestMove({
        fen,
        pgn: this.board.getPgn() || undefined,
        bestMove: evalResult.bestMove,
        evaluation: bestLine?.evaluation || 0,
        bestLine: bestLine?.pv?.slice(0, 6),
        depth: bestLine?.depth,
      });

      this.ui.showAnalysis(result.analysis);
    } catch (err) {
      this.ui.showAnalysis(`Error: ${err.message}`);
    } finally {
      this.ui.hideLoading();
    }
  }

  startCompare() {
    this.isComparing = true;
    this.compareMoves = [];
    this.compareFen = this.board.isViewingHistory() ? this.board.getViewFen() : this.board.getFen();
    const turn = this.compareFen.split(" ")[1] === "w" ? "White" : "Black";
    document.getElementById("compare-modal").classList.remove("hidden");
    document.getElementById("compare-modal").querySelector("p").textContent =
      `${turn} to move — type moves in algebraic notation (e.g. Nf3, e4, O-O)`;
    document.getElementById("compare-error").textContent = "";
    document.getElementById("btn-run-compare").disabled = true;
    this.updateCompareList();

    const input = document.getElementById("compare-input");
    const addBtn = document.getElementById("btn-add-compare");
    input.value = "";
    input.focus();

    this._onCompareInput = (e) => {
      if (e.key === "Enter") this.addCompareMove();
    };
    this._onCompareAdd = () => this.addCompareMove();
    input.addEventListener("keydown", this._onCompareInput);
    addBtn.addEventListener("click", this._onCompareAdd);
  }

  addCompareMove() {
    const input = document.getElementById("compare-input");
    const errorEl = document.getElementById("compare-error");
    const san = input.value.trim();
    if (!san) return;
    errorEl.textContent = "";

    if (this.compareMoves.find((m) => m.san === san)) {
      input.value = "";
      return;
    }

    let temp, move;
    try {
      temp = new Chess(this.compareFen);
    } catch (e) {
      console.error("[compare] Failed to load FEN:", this.compareFen, e);
      errorEl.textContent = "Internal error — invalid position";
      return;
    }

    try {
      move = temp.move(san);
    } catch {
      move = null;
    }

    if (!move) {
      const legal = temp.moves();
      console.log("[compare] Rejected:", san, "| FEN:", this.compareFen, "| Legal moves:", legal);
      errorEl.textContent = `Illegal move. Try: ${legal.slice(0, 8).join(", ")}…`;
      input.classList.add("invalid");
      setTimeout(() => input.classList.remove("invalid"), 400);
      return;
    }

    this.compareMoves.push({ san: move.san });
    input.value = "";
    input.focus();
    document.getElementById("btn-run-compare").disabled = this.compareMoves.length < 2;
    this.updateCompareList();
  }

  updateCompareList() {
    const list = document.getElementById("compare-moves-list");
    if (this.compareMoves.length === 0) {
      list.innerHTML = "";
      return;
    }

    list.innerHTML = this.compareMoves
      .map(
        (m, i) => `
      <div class="compare-move-item">
        <span>${m.san}</span>
        <span class="eval">evaluating...</span>
        <button class="remove-btn" data-idx="${i}">&times;</button>
      </div>`
      )
      .join("");

    list.querySelectorAll(".remove-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const idx = parseInt(e.target.dataset.idx);
        this.compareMoves.splice(idx, 1);
        document.getElementById("btn-run-compare").disabled = this.compareMoves.length < 2;
        this.updateCompareList();
      });
    });
  }

  cancelCompare() {
    this.isComparing = false;
    this.compareMoves = [];
    this.compareFen = null;
    document.getElementById("compare-modal").classList.add("hidden");

    const input = document.getElementById("compare-input");
    const addBtn = document.getElementById("btn-add-compare");
    if (this._onCompareInput) input.removeEventListener("keydown", this._onCompareInput);
    if (this._onCompareAdd) addBtn.removeEventListener("click", this._onCompareAdd);
    this._onCompareInput = null;
    this._onCompareAdd = null;
  }

  async runCompare() {
    document.getElementById("compare-modal").classList.add("hidden");
    this.ui.showLoading();

    const baseFen = this.compareFen;

    try {
      const evaluated = [];
      for (const m of this.compareMoves) {
        const temp = new Chess(baseFen);
        const moveResult = temp.move(m.san);
        if (!moveResult) continue;

        const evalResult = await this.engine.evaluate(temp.fen(), { depth: 16 });
        let evaluation = evalResult.lines[0]?.evaluation || 0;
        // Negate because we evaluated from the opponent's perspective
        evaluation = -evaluation;

        evaluated.push({
          move: m.san,
          evaluation,
          bestLine: evalResult.lines[0]?.pv?.slice(0, 5),
        });
      }

      const result = await api.compare({
        fen: baseFen,
        pgn: this.board.getPgn() || undefined,
        moves: evaluated,
      });

      this.ui.showAnalysis(result.analysis);

      this.board.clearArrows();
      const best = evaluated.sort((a, b) => b.evaluation - a.evaluation)[0];
      if (best) {
        const temp = new Chess(baseFen);
        try {
          const m = temp.move(best.move);
          if (m) this.board.drawArrow(m.from, m.to);
        } catch { /* skip arrow */ }
      }
    } catch (err) {
      this.ui.showAnalysis(`Error: ${err.message}`);
    } finally {
      this.cancelCompare();
      this.ui.hideLoading();
    }
  }

  async opponentAnalysis() {
    const pgn = this.board.getPgn();
    if (!pgn) {
      this.ui.showAnalysis("Load a game (PGN) first to analyze the opponent's play.");
      return;
    }

    this.ui.showLoading();

    try {
      // Walk through the game and find blunders
      const history = this.board.history({ verbose: true });
      const blunders = await this.findBlunders(history);

      if (blunders.length === 0) {
        this.ui.showAnalysis("No significant mistakes found in the opponent's play. They played well!");
        this.ui.hideLoading();
        return;
      }

      const result = await api.opponent({ pgn, blunders });
      this.ui.showAnalysis(result.analysis);
    } catch (err) {
      this.ui.showAnalysis(`Error: ${err.message}`);
    } finally {
      this.ui.hideLoading();
    }
  }

  async findBlunders(history) {
    const blunders = [];
    const tempChess = new Chess();

    for (let i = 0; i < history.length; i++) {
      const fenBefore = tempChess.fen();

      // Evaluate position before the move
      const evalBefore = await this.engine.evaluate(fenBefore, { depth: 14 });
      const bestBefore = evalBefore.lines[0]?.evaluation || 0;
      const bestMoveBefore = evalBefore.bestMove;

      // Make the actual move
      tempChess.move(history[i].san);

      // Evaluate after
      const evalAfter = await this.engine.evaluate(tempChess.fen(), { depth: 14 });
      const evalAfterVal = -(evalAfter.lines[0]?.evaluation || 0);

      // Check if this was a significant mistake
      const evalDiff = Math.abs(bestBefore - evalAfterVal);
      const isWhiteMove = i % 2 === 0;
      const worsened = isWhiteMove ? evalAfterVal < bestBefore - 0.8 : evalAfterVal > bestBefore + 0.8;

      if (worsened && evalDiff > 0.8) {
        // Convert UCI best move to SAN
        let bestMoveSan = bestMoveBefore || "?";
        try {
          const tc = new Chess(fenBefore);
          const from = bestMoveBefore.substring(0, 2);
          const to = bestMoveBefore.substring(2, 4);
          const promo = bestMoveBefore.length > 4 ? bestMoveBefore[4] : undefined;
          const m = tc.move({ from, to, promotion: promo });
          if (m) bestMoveSan = m.san;
        } catch { /* keep UCI */ }

        blunders.push({
          moveNumber: Math.floor(i / 2) + 1,
          move: history[i].san,
          evaluation: evalAfterVal,
          bestMove: bestMoveSan,
          bestEvaluation: bestBefore,
        });
      }

      // Limit to 5 blunders to keep API fast
      if (blunders.length >= 5) break;
    }

    return blunders;
  }

  loadPgn() {
    const pgn = document.getElementById("pgn-input").value.trim();
    if (!pgn) return;
    try {
      const result = this.board.loadPgn(pgn);
      this.ui.updateMoveList(result.history, this.board);
      this.ui.highlightMove(this.board.viewIndex);
      this.ui.showAnalysis("PGN loaded successfully. Use the analysis tools above or navigate through moves.");
    } catch (err) {
      this.ui.showAnalysis(`Error loading PGN: ${err.message}`);
    }
  }

  loadFen() {
    const fen = document.getElementById("fen-input").value.trim();
    if (!fen) return;
    try {
      this.board.setPosition(fen);
      this.ui.showAnalysis("Position loaded. Use the analysis tools above.");
    } catch (err) {
      this.ui.showAnalysis(`Error loading FEN: ${err.message}`);
    }
  }
}
