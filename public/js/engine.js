const STOCKFISH_JS = "https://cdn.jsdelivr.net/npm/stockfish@16/src/stockfish-nnue-16-single.js";
const STOCKFISH_WASM = "https://cdn.jsdelivr.net/npm/stockfish@16/src/stockfish-nnue-16-single.wasm";

async function createEngineWorker() {
  // Fetch the engine JS source (CORS-safe via fetch, unlike importScripts)
  const res = await fetch(STOCKFISH_JS);
  if (!res.ok) throw new Error(`Failed to fetch engine: ${res.status}`);
  let source = await res.text();

  // Replace every occurrence of the relative WASM filename with the absolute CDN URL.
  // The minified emscripten code references it as a string literal in multiple places.
  source = source.replaceAll(
    '"stockfish-nnue-16-single.wasm"',
    `"${STOCKFISH_WASM}"`
  );

  const blob = new Blob([source], { type: "application/javascript" });
  return new Worker(URL.createObjectURL(blob));
}

export class StockfishEngine {
  constructor() {
    this.worker = null;
    this.ready = false;
    this.currentResolve = null;
    this.lines = [];
    this.skillLevel = 10;
    this._onReady = null;
    this._onReadyOk = null;
  }

  async init() {
    if (this.worker) return;

    return new Promise(async (resolve, reject) => {
      try {
        this.worker = await createEngineWorker();
      } catch (err) {
        console.warn("Engine worker creation failed:", err);
        return reject(new Error("Chess engine unavailable"));
      }

      this.worker.onmessage = (e) => {
        const line = typeof e.data === "string" ? e.data : e.data?.toString?.() ?? "";
        this.handleMessage(line);
      };

      this.worker.onerror = (err) => {
        console.warn("Engine runtime error:", err);
      };

      const timeout = setTimeout(() => {
        reject(new Error("Engine init timeout"));
      }, 15000);

      this._onReady = () => {
        this.ready = true;
        this.send("isready");
        this._onReadyOk = () => {
          clearTimeout(timeout);
          resolve();
        };
      };

      this.send("uci");
    });
  }

  handleMessage(line) {
    if (line === "uciok" && this._onReady) {
      this._onReady();
      this._onReady = null;
      return;
    }

    if (line === "readyok" && this._onReadyOk) {
      this._onReadyOk();
      this._onReadyOk = null;
      return;
    }

    if (line.startsWith("info depth") && line.includes(" pv ")) {
      const parsed = this.parseInfo(line);
      if (parsed) {
        const existing = this.lines.findIndex((l) => l.multipv === parsed.multipv);
        if (existing >= 0) this.lines[existing] = parsed;
        else this.lines.push(parsed);
      }
    }

    if (line.startsWith("bestmove")) {
      const match = line.match(/bestmove\s+(\S+)/);
      if (this.currentResolve) {
        this.currentResolve({
          bestMove: match?.[1] || null,
          lines: [...this.lines],
        });
        this.currentResolve = null;
        this.lines = [];
      }
    }
  }

  parseInfo(line) {
    const depth = parseInt(line.match(/depth\s+(\d+)/)?.[1] || "0");
    const scoreMatch = line.match(/score\s+(cp|mate)\s+(-?\d+)/);
    const pvMatch = line.match(/\spv\s+(.+)/);
    const multipvMatch = line.match(/multipv\s+(\d+)/);

    if (!scoreMatch || !pvMatch) return null;

    let evaluation;
    if (scoreMatch[1] === "cp") {
      evaluation = parseInt(scoreMatch[2]) / 100;
    } else {
      const mateIn = parseInt(scoreMatch[2]);
      evaluation = mateIn > 0 ? 100 - mateIn : -100 + Math.abs(mateIn);
    }

    return {
      depth,
      evaluation,
      pv: pvMatch[1].trim().split(/\s+/),
      multipv: parseInt(multipvMatch?.[1] || "1"),
      isMate: scoreMatch[1] === "mate",
      mateIn: scoreMatch[1] === "mate" ? parseInt(scoreMatch[2]) : null,
    };
  }

  send(cmd) {
    if (this.worker) this.worker.postMessage(cmd);
  }

  setSkillLevel(level) {
    this.skillLevel = level;
    this.send(`setoption name Skill Level value ${level}`);
  }

  async evaluate(fen, { depth = 18, multiPv = 1 } = {}) {
    if (!this.ready) await this.init();

    return new Promise((resolve) => {
      this.currentResolve = resolve;
      this.lines = [];
      this.send("stop");
      this.send("ucinewgame");
      this.send(`setoption name MultiPV value ${multiPv}`);
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    });
  }

  async getBotMove(fen, difficulty) {
    if (!this.ready) await this.init();

    return new Promise((resolve) => {
      this.currentResolve = resolve;
      this.lines = [];
      this.send("stop");
      this.send(`setoption name Skill Level value ${difficulty}`);
      this.send(`setoption name MultiPV value 1`);
      this.send(`position fen ${fen}`);
      const depth = Math.min(8 + Math.floor(difficulty / 3), 20);
      this.send(`go depth ${depth}`);
    });
  }

  stop() {
    this.send("stop");
  }

  destroy() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.ready = false;
    }
  }
}
