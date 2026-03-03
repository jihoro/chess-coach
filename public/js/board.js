import { Chessboard, COLOR, FEN, INPUT_EVENT_TYPE, PIECE } from "cm-chessboard";
import { Markers, MARKER_TYPE } from "cm-chessboard/markers";
import { Arrows, ARROW_TYPE } from "cm-chessboard/arrows";
import { PromotionDialog } from "cm-chessboard/promotion";
import { Chess } from "chess.js";

export { Chess };

export class ChessBoard {
  constructor(containerId, { onMove, onMoveStart, onNavigate } = {}) {
    this.containerId = containerId;
    this.onMoveCallback = onMove;
    this.onMoveStartCallback = onMoveStart;
    this.onNavigateCallback = onNavigate;
    this.board = null;
    this.chess = null;
    this.inputEnabled = false;
    this.moveInputColor = null;
    this.positionHistory = [];
    this.viewIndex = 0;
    this._inputMode = null;
    this._inputColor = null;
  }

  async init() {
    this.chess = new Chess();

    this.board = new Chessboard(document.getElementById(this.containerId), {
      position: FEN.start,
      assetsUrl: "https://cdn.jsdelivr.net/npm/cm-chessboard@8.11.5/assets/",
      style: {
        cssClass: "default",
        showCoordinates: true,
        borderType: "thin",
        pieces: {
          file: "pieces/staunty.svg",
        },
        animationDuration: 200,
      },
      extensions: [
        { class: Markers },
        { class: Arrows },
        { class: PromotionDialog },
      ],
    });

    this.positionHistory = [FEN.start];
    this.viewIndex = 0;
  }

  enableInput(color) {
    this.moveInputColor = color === "w" ? COLOR.white : COLOR.black;
    this.inputEnabled = true;
    this._inputMode = "color";
    this._inputColor = color;
    this.board.enableMoveInput(this.handleInput.bind(this), this.moveInputColor);
  }

  disableInput() {
    this.inputEnabled = false;
    this.board.disableMoveInput();
  }

  enableFreeInput() {
    this.inputEnabled = true;
    this._inputMode = "free";
    this._inputColor = null;
    this.board.enableMoveInput(this.handleInput.bind(this));
  }

  handleInput(event) {
    if (this.isViewingHistory()) return false;

    if (event.type === INPUT_EVENT_TYPE.moveInputStarted) {
      const moves = this.chess.moves({ square: event.squareFrom, verbose: true });
      if (moves.length === 0) return false;
      this.clearMarkers();
      for (const m of moves) {
        this.board.addMarker(MARKER_TYPE.dot, m.to);
      }
      if (this.onMoveStartCallback) this.onMoveStartCallback(event.squareFrom);
      return true;
    }

    if (event.type === INPUT_EVENT_TYPE.validateMoveInput) {
      const move = this.chess.move({
        from: event.squareFrom,
        to: event.squareTo,
        promotion: "q",
      });

      if (!move) return false;

      this.clearMarkers();
      this._pushPosition(this.chess.fen());
      this.board.setPosition(this.chess.fen(), true);

      if (this.onMoveCallback) {
        this.onMoveCallback({
          from: event.squareFrom,
          to: event.squareTo,
          san: move.san,
          fen: this.chess.fen(),
          pgn: this.chess.pgn(),
          isGameOver: this.chess.isGameOver(),
          isCheck: this.chess.isCheck(),
          isCheckmate: this.chess.isCheckmate(),
          isDraw: this.chess.isDraw(),
          turn: this.chess.turn(),
        });
      }
      return true;
    }

    if (event.type === INPUT_EVENT_TYPE.moveInputCanceled) {
      this.clearMarkers();
    }

    return true;
  }

  setPosition(fen, animated = true) {
    this.chess.load(fen);
    this.board.setPosition(fen, animated);
    this._resetHistory(fen);
  }

  loadPgn(pgn) {
    this.chess.loadPgn(pgn);
    this._rebuildHistory();
    this.board.setPosition(this.chess.fen(), true);
    return {
      fen: this.chess.fen(),
      pgn: this.chess.pgn(),
      history: this.chess.history({ verbose: true }),
    };
  }

  makeMove(moveStr) {
    const move = this.chess.move(moveStr);
    if (!move) return null;
    this._pushPosition(this.chess.fen());
    this.board.setPosition(this.chess.fen(), true);
    return {
      ...move,
      fen: this.chess.fen(),
      pgn: this.chess.pgn(),
    };
  }

  makeMoveUCI(from, to, promotion) {
    const move = this.chess.move({ from, to, promotion: promotion || undefined });
    if (!move) return null;
    this._pushPosition(this.chess.fen());
    this.board.setPosition(this.chess.fen(), true);
    return {
      ...move,
      fen: this.chess.fen(),
      pgn: this.chess.pgn(),
    };
  }

  undo() {
    const move = this.chess.undo();
    if (move) {
      if (this.positionHistory.length > 1) {
        this.positionHistory.pop();
        this.viewIndex = this.positionHistory.length - 1;
      }
      this.board.setPosition(this.chess.fen(), true);
    }
    return move;
  }

  reset() {
    this.chess.reset();
    this.board.setPosition(FEN.start, true);
    this._resetHistory(FEN.start);
  }

  getFen() { return this.chess.fen(); }
  getPgn() { return this.chess.pgn(); }
  getTurn() { return this.chess.turn(); }
  isGameOver() { return this.chess.isGameOver(); }
  getMoves(opts) { return this.chess.moves(opts); }
  history(opts) { return this.chess.history(opts); }

  setOrientation(color) {
    this.board.setOrientation(color === "w" ? COLOR.white : COLOR.black);
  }

  clearMarkers() {
    this.board.removeMarkers();
  }

  clearArrows() {
    this.board.removeArrows();
  }

  highlightSquare(square, type = MARKER_TYPE.frame) {
    this.board.addMarker(type, square);
  }

  drawArrow(from, to) {
    this.board.addArrow(ARROW_TYPE.default, from, to);
  }

  drawMoveArrow(uciMove) {
    if (uciMove && uciMove.length >= 4) {
      const from = uciMove.substring(0, 2);
      const to = uciMove.substring(2, 4);
      this.drawArrow(from, to);
    }
  }

  // --- Position history & navigation ---

  _resetHistory(fen) {
    this.positionHistory = [fen];
    this.viewIndex = 0;
  }

  _pushPosition(fen) {
    this.positionHistory.push(fen);
    this.viewIndex = this.positionHistory.length - 1;
  }

  _rebuildHistory() {
    const moves = this.chess.history();
    const temp = new Chess();
    this.positionHistory = [temp.fen()];
    for (const san of moves) {
      temp.move(san);
      this.positionHistory.push(temp.fen());
    }
    this.viewIndex = this.positionHistory.length - 1;
  }

  isViewingHistory() {
    return this.viewIndex < this.positionHistory.length - 1;
  }

  getViewFen() {
    return this.positionHistory[this.viewIndex];
  }

  goToMove(index) {
    const clamped = Math.max(0, Math.min(index, this.positionHistory.length - 1));
    if (clamped === this.viewIndex) return;
    this.viewIndex = clamped;
    this.clearMarkers();
    this.clearArrows();
    this.board.setPosition(this.positionHistory[this.viewIndex], true);

    if (this.isViewingHistory()) {
      this.board.disableMoveInput();
    } else {
      this._restoreInput();
    }

    if (this.onNavigateCallback) {
      this.onNavigateCallback(this.viewIndex, this.positionHistory.length);
    }
  }

  goBack() { this.goToMove(this.viewIndex - 1); }
  goForward() { this.goToMove(this.viewIndex + 1); }
  goToStart() { this.goToMove(0); }
  goToEnd() { this.goToMove(this.positionHistory.length - 1); }

  _restoreInput() {
    if (this.chess.isGameOver()) return;
    if (this._inputMode === "free") {
      this.board.enableMoveInput(this.handleInput.bind(this));
    } else if (this._inputMode === "color") {
      this.moveInputColor = this._inputColor === "w" ? COLOR.white : COLOR.black;
      this.board.enableMoveInput(this.handleInput.bind(this), this.moveInputColor);
    }
  }
}
