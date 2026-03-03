import { ChessBoard } from "./board.js";
import { StockfishEngine } from "./engine.js";
import { AnalysisMode } from "./analysis.js";
import { CoachingMode } from "./coaching.js";

class App {
  constructor() {
    this.board = null;
    this.engine = null;
    this.analysisMode = null;
    this.coachingMode = null;
    this.currentMode = "analysis";
  }

  async init() {
    const ui = new UI();
    this.ui = ui;

    // Init board
    this.board = new ChessBoard("board", {
      onMove: (move) => this.handleMove(move),
      onNavigate: (viewIndex, totalPositions) => this.handleNavigate(viewIndex, totalPositions),
    });
    await this.board.init();

    // Init engine
    this.engine = new StockfishEngine();
    ui.showLoading("Initializing engine...");
    try {
      await this.engine.init();
    } catch (err) {
      console.warn("Engine init failed, analysis will be limited:", err);
    }
    ui.hideLoading();

    // Init modes
    this.analysisMode = new AnalysisMode(this.board, this.engine, ui);
    this.coachingMode = new CoachingMode(this.board, this.engine, ui);

    // Tab switching
    document.querySelectorAll(".tab").forEach((tab) => {
      tab.addEventListener("click", () => this.switchMode(tab.dataset.mode));
    });

    // Navigation buttons
    document.getElementById("btn-move-start").addEventListener("click", () => this.board.goToStart());
    document.getElementById("btn-move-back").addEventListener("click", () => this.board.goBack());
    document.getElementById("btn-move-forward").addEventListener("click", () => this.board.goForward());
    document.getElementById("btn-move-end").addEventListener("click", () => this.board.goToEnd());

    // Keyboard navigation
    document.addEventListener("keydown", (e) => {
      const tag = e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") { e.preventDefault(); this.board.goBack(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); this.board.goForward(); }
      else if (e.key === "Home") { e.preventDefault(); this.board.goToStart(); }
      else if (e.key === "End") { e.preventDefault(); this.board.goToEnd(); }
    });

    // Start in analysis mode
    this.analysisMode.activate();
  }

  switchMode(mode) {
    if (mode === this.currentMode) return;

    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelector(`.tab[data-mode="${mode}"]`).classList.add("active");

    if (this.currentMode === "analysis") this.analysisMode.deactivate();
    if (this.currentMode === "coaching") this.coachingMode.deactivate();

    this.board.onMoveCallback = (move) => this.handleMove(move);

    document.getElementById("analysis-panel").classList.toggle("hidden", mode !== "analysis");
    document.getElementById("coaching-panel").classList.toggle("hidden", mode !== "coaching");

    this.currentMode = mode;

    if (mode === "analysis") this.analysisMode.activate();
    if (mode === "coaching") this.coachingMode.activate();
  }

  handleMove(move) {
    if (this.currentMode === "analysis") {
      const history = this.board.history({ verbose: true });
      this.ui.updateMoveList(history, this.board);
      this.ui.highlightMove(this.board.viewIndex);
    }
  }

  async handleNavigate(viewIndex, totalPositions) {
    this.ui.highlightMove(viewIndex);

    // Re-evaluate position with Stockfish
    if (this.engine?.ready) {
      try {
        const fen = this.board.getViewFen();
        const turnFromFen = fen.split(" ")[1];
        const evalResult = await this.engine.evaluate(fen, { depth: 14 });
        if (this.board.viewIndex === viewIndex) {
          this.ui.updateEval(evalResult.lines[0]?.evaluation || 0, turnFromFen);
        }
      } catch { /* ignore eval errors during navigation */ }
    }
  }
}

class UI {
  constructor() {
    this.moveListEl = document.getElementById("move-list");
    this.evalFill = document.getElementById("eval-fill");
    this.evalText = document.getElementById("eval-text");
    this.analysisOutput = document.getElementById("analysis-output");
    this.loadingOverlay = document.getElementById("loading-overlay");
  }

  showLoading(text) {
    const span = this.loadingOverlay.querySelector("span");
    if (text) span.textContent = text;
    else span.textContent = "AI is thinking...";
    this.loadingOverlay.classList.remove("hidden");
  }

  hideLoading() {
    this.loadingOverlay.classList.add("hidden");
  }

  updateEval(evaluation, turn) {
    // evaluation is from white's perspective
    // Convert to percentage for the bar (50% = even)
    const clampedEval = Math.max(-10, Math.min(10, evaluation));
    const percentage = 50 + (clampedEval / 10) * 50;
    this.evalFill.style.width = `${percentage}%`;

    let displayEval;
    if (Math.abs(evaluation) > 90) {
      const mateIn = Math.abs(100 - Math.abs(evaluation));
      displayEval = `M${mateIn}`;
      if (evaluation < 0) displayEval = `-${displayEval}`;
    } else {
      displayEval = evaluation > 0 ? `+${evaluation.toFixed(1)}` : evaluation.toFixed(1);
    }
    this.evalText.textContent = displayEval;

    // Color the eval text
    if (evaluation > 0.5) this.evalText.style.color = "var(--white-eval)";
    else if (evaluation < -0.5) this.evalText.style.color = "var(--text-dim)";
    else this.evalText.style.color = "var(--text)";
  }

  showAnalysis(text) {
    this.analysisOutput.innerHTML = this.formatMarkdown(text);
  }

  formatMarkdown(text) {
    return text
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/^### (.+)$/gm, '<h4 style="margin: 8px 0 4px; color: var(--accent);">$1</h4>')
      .replace(/^## (.+)$/gm, '<h3 style="margin: 10px 0 4px; color: var(--accent);">$1</h3>')
      .replace(/^\d+\.\s/gm, (match) => `<br>${match}`)
      .replace(/\n/g, "<br>");
  }

  updateMoveList(history, board) {
    this._board = board || this._board;
    this._ensureMoveListDelegation();
    if (!history || history.length === 0) {
      this.moveListEl.innerHTML = '<span style="color: var(--text-dim)">No moves yet</span>';
      return;
    }

    let html = "";
    for (let i = 0; i < history.length; i++) {
      if (i % 2 === 0) {
        html += `<span class="move-number">${Math.floor(i / 2) + 1}.</span>`;
      }
      const move = typeof history[i] === "string" ? history[i] : history[i].san;
      html += `<span class="move" data-idx="${i}">${move}</span> `;
    }
    this.moveListEl.innerHTML = html;
    this.moveListEl.scrollTop = this.moveListEl.scrollHeight;
  }

  appendMove(san, moveNum, color, board) {
    this._board = board || this._board;
    this._ensureMoveListDelegation();
    const placeholder = this.moveListEl.querySelector('span[style]');
    if (placeholder && placeholder.textContent === "No moves yet") {
      this.moveListEl.innerHTML = "";
    }

    const totalMoves = this.moveListEl.querySelectorAll(".move").length;
    const idx = totalMoves;

    if (color === "w") {
      this.moveListEl.innerHTML += `<span class="move-number">${moveNum}.</span>`;
    }
    this.moveListEl.innerHTML += `<span class="move" data-idx="${idx}">${san}</span> `;
    this.moveListEl.scrollTop = this.moveListEl.scrollHeight;
  }

  _ensureMoveListDelegation() {
    if (this._moveListDelegated) return;
    this._moveListDelegated = true;
    this.moveListEl.addEventListener("click", (e) => {
      const moveEl = e.target.closest(".move");
      if (!moveEl || !this._board) return;
      const idx = parseInt(moveEl.dataset.idx);
      this._board.goToMove(idx + 1);
    });
  }

  highlightMove(viewIndex) {
    this.moveListEl.querySelectorAll(".move").forEach((el) => el.classList.remove("active"));
    // viewIndex 0 = starting position (no move highlighted)
    // viewIndex N = after the Nth half-move, so data-idx = N - 1
    if (viewIndex > 0) {
      const target = this.moveListEl.querySelector(`.move[data-idx="${viewIndex - 1}"]`);
      if (target) {
        target.classList.add("active");
        // Auto-scroll to keep active move visible
        const container = this.moveListEl;
        const top = target.offsetTop - container.offsetTop;
        if (top < container.scrollTop || top + target.offsetHeight > container.scrollTop + container.clientHeight) {
          target.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      }
    }
  }

  clearCoachingOutput() {
    document.getElementById("coaching-output").innerHTML = "";
  }
}

// Boot
const app = new App();
app.init().catch((err) => {
  console.error("Failed to initialize app:", err);
  document.getElementById("board").innerHTML = `<div style="padding: 20px; color: var(--danger);">Failed to load: ${err.message}</div>`;
});
