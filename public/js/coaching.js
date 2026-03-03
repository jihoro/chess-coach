import { api } from "./api.js";
import { Chess } from "./board.js";

export class CoachingMode {
  constructor(board, engine, ui) {
    this.board = board;
    this.engine = engine;
    this.ui = ui;
    this.gameId = null;
    this.playerColor = "w";
    this.difficulty = 10;
    this.moveNumber = 0;
    this.isPlayerTurn = true;
    this.thinking = false;
    this.engineAvailable = false;
    this.lastHint = null;
    this.setupListeners();
  }

  setupListeners() {
    document.getElementById("btn-start-coaching").addEventListener("click", () => this.startGame());
    document.getElementById("btn-hint").addEventListener("click", () => this.getHint());
    document.getElementById("btn-explain").addEventListener("click", () => this.explain());
    document.getElementById("btn-resign").addEventListener("click", () => this.newGame());

    document.querySelectorAll(".color-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        document.querySelectorAll(".color-btn").forEach((b) => b.classList.remove("active"));
        e.target.classList.add("active");
        this.playerColor = e.target.dataset.color;
      });
    });

    const diffSlider = document.getElementById("difficulty");
    diffSlider.addEventListener("input", (e) => {
      this.difficulty = parseInt(e.target.value);
      document.getElementById("difficulty-label").textContent = this.difficulty;
    });
  }

  activate() {
    if (this.gameId) {
      this.board.onMoveCallback = (move) => this.handlePlayerMove(move);
      this.board.setOrientation(this.playerColor);
      const isMyTurn = this.board.getTurn() === this.playerColor;
      if (isMyTurn && !this.thinking && !this.board.isViewingHistory()) {
        this.board.enableInput(this.playerColor);
      }
    }
  }

  deactivate() {
    this.board.disableInput();
  }

  async startGame() {
    this.ui.clearCoachingOutput();
    this.board.reset();
    this.board.setOrientation(this.playerColor);
    this.moveNumber = 0;
    this.thinking = false;

    // Show game panel immediately so messages are visible
    document.getElementById("coaching-setup").classList.add("hidden");
    document.getElementById("coaching-game").classList.remove("hidden");
    this.ui.updateMoveList([]);

    // Check engine availability
    this.engineAvailable = this.engine.ready;
    if (!this.engineAvailable) {
      try {
        await this.engine.init();
        this.engineAvailable = true;
      } catch {
        this.engineAvailable = false;
        this.addCoachMessage("system", "Chess engine unavailable. Bot will make random legal moves.");
      }
    }

    try {
      const result = await api.coaching.create({
        playerColor: this.playerColor,
        difficulty: this.difficulty,
      });

      this.gameId = result.id;
    } catch (err) {
      // If DO fails, still allow playing with a local-only session
      this.gameId = "local-" + Date.now();
      this.addCoachMessage("system", "Playing in offline mode (AI coaching unavailable).");
    }

    this.isPlayerTurn = this.playerColor === "w";

    this.addCoachMessage("system", `Game started! You're playing as ${this.playerColor === "w" ? "White" : "Black"}. Bot difficulty: ${this.difficulty}/20. Good luck!`);

    // Set up move handler for coaching
    this.board.onMoveCallback = (move) => this.handlePlayerMove(move);

    if (!this.isPlayerTurn) {
      await this.makeBotMove();
    } else {
      this.board.enableInput(this.playerColor);
    }
  }

  async handlePlayerMove(move) {
    if (this.thinking || this.board.isViewingHistory()) return;
    this.thinking = true;
    this.board.disableInput();
    this.board.clearArrows();
    this.lastHint = null;
    this.moveNumber++;

    const moveNum = Math.ceil(this.moveNumber / 2);
    this.ui.appendMove(move.san, moveNum, this.playerColor, this.board);

    // Evaluate the position after the player's move
    let evaluation;
    if (this.engineAvailable) {
      try {
        const evalResult = await this.engine.evaluate(move.fen, { depth: 16 });
        evaluation = evalResult.lines[0]?.evaluation || 0;
        if (this.playerColor === "b") evaluation = -evaluation;
        this.ui.updateEval(evalResult.lines[0]?.evaluation || 0, move.turn);
      } catch { /* continue without eval */ }
    }

    if (move.isGameOver) {
      this.handleGameOver(move);
      this.thinking = false;
      return;
    }

    // Get bot move
    try {
      let botUci = null;

      if (this.engineAvailable) {
        const botResult = await this.engine.getBotMove(move.fen, this.difficulty);
        botUci = botResult.bestMove;
      }

      // Fallback: pick a random legal move if engine unavailable
      if (!botUci) {
        const tempChess = new Chess(move.fen);
        const legalMoves = tempChess.moves({ verbose: true });
        if (legalMoves.length > 0) {
          const pick = legalMoves[Math.floor(Math.random() * legalMoves.length)];
          botUci = pick.from + pick.to + (pick.promotion || "");
        }
      }

      if (botUci) {
        const from = botUci.substring(0, 2);
        const to = botUci.substring(2, 4);
        const promo = botUci.length > 4 ? botUci[4] : undefined;
        const botMoveResult = this.board.makeMoveUCI(from, to, promo);

        if (botMoveResult) {
          this.moveNumber++;
          const botMoveNum = Math.ceil(this.moveNumber / 2);
          this.ui.appendMove(botMoveResult.san, botMoveNum, this.playerColor === "w" ? "b" : "w", this.board);
          this.ui.highlightMove(this.board.viewIndex);

          if (this.engineAvailable) {
            try {
              const evalAfterBot = await this.engine.evaluate(this.board.getFen(), { depth: 14 });
              this.ui.updateEval(evalAfterBot.lines[0]?.evaluation || 0, this.board.getTurn());
            } catch { /* ok */ }
          }

          if (this.board.isGameOver()) {
            this.handleGameOver({
              isCheckmate: this.board.chess?.isCheckmate(),
              isDraw: this.board.chess?.isDraw(),
              isGameOver: true,
            });
            this.thinking = false;
            return;
          }
        }
      }


    } catch (err) {
      this.addCoachMessage("error", `Error during move: ${err.message}`);
    }

    this.thinking = false;
    this.board.enableInput(this.playerColor);
  }

  async makeBotMove() {
    this.thinking = true;
    this.addCoachMessage("system", "Bot is thinking...");

    try {
      let botUci = null;

      if (this.engineAvailable) {
        const fen = this.board.getFen();
        const botResult = await this.engine.getBotMove(fen, this.difficulty);
        botUci = botResult.bestMove;
      }

      // Fallback: random legal move
      if (!botUci) {
        const legalMoves = this.board.getMoves({ verbose: true });
        if (legalMoves.length > 0) {
          const pick = legalMoves[Math.floor(Math.random() * legalMoves.length)];
          botUci = pick.from + pick.to + (pick.promotion || "");
        }
      }

      if (botUci) {
        const from = botUci.substring(0, 2);
        const to = botUci.substring(2, 4);
        const promo = botUci.length > 4 ? botUci[4] : undefined;
        const botMoveResult = this.board.makeMoveUCI(from, to, promo);

        if (botMoveResult) {
          this.moveNumber++;
          const moveNum = Math.ceil(this.moveNumber / 2);
          this.ui.appendMove(botMoveResult.san, moveNum, this.playerColor === "w" ? "b" : "w", this.board);
          this.ui.highlightMove(this.board.viewIndex);

          if (this.engineAvailable) {
            try {
              const evalResult = await this.engine.evaluate(this.board.getFen(), { depth: 14 });
              this.ui.updateEval(evalResult.lines[0]?.evaluation || 0, this.board.getTurn());
            } catch { /* ok */ }
          }
        }
      }

      this.removeLastSystemMessage();
    } catch (err) {
      this.addCoachMessage("error", `Bot error: ${err.message}`);
    }

    this.thinking = false;
    this.board.enableInput(this.playerColor);
  }

  async getHint() {
    if (this.thinking) return;
    if (!this.engineAvailable) {
      this.addCoachMessage("hint", "Hints require the chess engine. Try analyzing the pawn structure and piece activity.");
      return;
    }

    try {
      const fen = this.board.getFen();
      const evalResult = await this.engine.evaluate(fen, { depth: 16, multiPv: 1 });
      const bestLine = evalResult.lines[0];
      if (!bestLine?.pv[0]) return;

      const bestUci = bestLine.pv[0];
      let bestSan = bestUci;
      try {
        const tc = new Chess(fen);
        const from = bestUci.substring(0, 2);
        const to = bestUci.substring(2, 4);
        const promo = bestUci.length > 4 ? bestUci[4] : undefined;
        const m = tc.move({ from, to, promotion: promo });
        if (m) bestSan = m.san;
      } catch { /* keep UCI */ }

      this.lastHint = { san: bestSan, uci: bestUci, evaluation: bestLine.evaluation };
      this.board.clearArrows();
      this.board.drawMoveArrow(bestUci);
      this.addCoachMessage("hint", `Best move: **${bestSan}**`);
    } catch (err) {
      this.addCoachMessage("error", `Error: ${err.message}`);
    }
  }

  async explain() {
    if (!this.gameId || this.thinking) return;
    if (this.gameId.startsWith("local-")) {
      this.addCoachMessage("explain", "Explanations require an online connection.");
      return;
    }
    this.ui.showLoading();

    try {
      const fen = this.board.getFen();
      let evaluation;
      let bestMove;
      let bestMoveEval;

      if (this.lastHint) {
        bestMove = this.lastHint.san;
        bestMoveEval = this.lastHint.evaluation;
      }

      if (this.engineAvailable) {
        try {
          const evalResult = await this.engine.evaluate(fen, { depth: 16, multiPv: 1 });
          evaluation = evalResult.lines[0]?.evaluation;

          if (!bestMove && evalResult.lines[0]?.pv[0]) {
            const bestUci = evalResult.lines[0].pv[0];
            bestMoveEval = evaluation;
            try {
              const tc = new Chess(fen);
              const from = bestUci.substring(0, 2);
              const to = bestUci.substring(2, 4);
              const promo = bestUci.length > 4 ? bestUci[4] : undefined;
              const m = tc.move({ from, to, promotion: promo });
              if (m) bestMove = m.san;
            } catch { /* skip */ }
          }
        } catch { /* ok */ }
      }

      const result = await api.coaching.explain(this.gameId, {
        fen,
        pgn: this.board.getPgn(),
        evaluation,
        bestMove,
        bestMoveEval,
      });

      this.addCoachMessage("explain", result.explanation);
    } catch (err) {
      this.addCoachMessage("error", `Error: ${err.message}`);
    } finally {
      this.ui.hideLoading();
    }
  }

  handleGameOver(move) {
    let msg;
    if (move.isCheckmate) {
      const winner = this.board.getTurn() === "w" ? "Black" : "White";
      msg = `Checkmate! ${winner} wins!`;
    } else if (move.isDraw) {
      msg = "Game drawn!";
    } else {
      msg = "Game over!";
    }
    this.addCoachMessage("system", msg);
    this.board.disableInput();
  }

  newGame() {
    this.gameId = null;
    this.moveNumber = 0;
    this.thinking = false;
    this.board.reset();
    this.board.disableInput();
    this.ui.clearCoachingOutput();
    this.ui.updateMoveList([]);
    this.ui.updateEval(0, "w");
    document.getElementById("coaching-setup").classList.remove("hidden");
    document.getElementById("coaching-game").classList.add("hidden");
  }

  addCoachMessage(type, text) {
    const output = document.getElementById("coaching-output");
    const div = document.createElement("div");
    div.className = "coach-message";

    const labels = {
      coach: "Coach",
      hint: "Hint",
      explain: "Explanation",
      system: "System",
      error: "Error",
    };

    const colors = {
      coach: "var(--accent)",
      hint: "var(--warning)",
      explain: "var(--success)",
      system: "var(--text-dim)",
      error: "var(--danger)",
    };

    div.innerHTML = `<div class="coach-label" style="color:${colors[type] || "var(--text-dim)"}">${labels[type] || type}</div><div>${this.formatText(text)}</div>`;
    output.appendChild(div);
    output.scrollTop = output.scrollHeight;
  }

  removeLastSystemMessage() {
    const output = document.getElementById("coaching-output");
    const messages = output.querySelectorAll(".coach-message");
    for (let i = messages.length - 1; i >= 0; i--) {
      const label = messages[i].querySelector(".coach-label");
      if (label && label.textContent === "System") {
        messages[i].remove();
        break;
      }
    }
  }

  formatText(text) {
    if (!text) return "";
    return text
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br>");
  }
}
