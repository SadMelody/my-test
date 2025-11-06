// 游戏常量
const COLS = 10;
const ROWS = 20;
const BLOCK = 30; // 单元格像素

// 速度级别（毫秒/行），等级1开始
const LEVEL_SPEED = [
  1000, 800, 650, 520, 430, 360, 300, 260, 220, 190,
  170, 150, 130, 115, 100, 90, 80, 72, 64, 58
];

// 颜色映射
const COLORS = {
  I: "#5ce1e6",
  O: "#ffdc64",
  T: "#bd93f9",
  S: "#50fa7b",
  Z: "#ff6b6b",
  J: "#6cb2ff",
  L: "#ffa861",
  G: "#1b2040", // 网格
  B: "#0a0d1a"  // 背景
};

// 形状定义（4x4矩阵）
const SHAPES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  O: [
    [0, 1, 1, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  T: [
    [0, 1, 0, 0],
    [1, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  S: [
    [0, 1, 1, 0],
    [1, 1, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  Z: [
    [1, 1, 0, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  J: [
    [1, 0, 0, 0],
    [1, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  L: [
    [0, 0, 1, 0],
    [1, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ]
};

const TYPES = Object.keys(SHAPES); // ["I","O","T","S","Z","J","L"]

// 7袋算法
class SevenBag {
  constructor() {
    this.bag = [];
    this.refill();
  }
  refill() {
    this.bag = TYPES.slice();
    for (let i = this.bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
    }
  }
  next() {
    if (this.bag.length === 0) this.refill();
    return this.bag.pop();
  }
}

// 棋盘
function createBoard(cols, rows) {
  const board = [];
  for (let r = 0; r < rows; r++) {
    const row = new Array(cols).fill(null);
    board.push(row);
  }
  return board;
}

function cloneMatrix(m) {
  return m.map(row => row.slice());
}

function rotateMatrixCW(m) {
  const size = m.length;
  const res = createBoard(size, size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      res[c][size - 1 - r] = m[r][c];
    }
  }
  return res;
}

function rotateMatrixCCW(m) {
  const size = m.length;
  const res = createBoard(size, size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      res[size - 1 - c][r] = m[r][c];
    }
  }
  return res;
}

// 活动方块
class Piece {
  constructor(type) {
    this.type = type;
    this.matrix = cloneMatrix(SHAPES[type]);
    this.x = 3; // 初始列
    this.y = 0; // 初始行（直接可见，避免首帧不可见）
    this.lockDelayMs = 0;
    this.r = 0; // 旋转状态：0,1,2,3 (0=spawn, 1=R, 2=2, 3=L)
  }
}

// SRS 踢墙表（来自 Tetris Guideline）
// 对 JLSTZ
const SRS_JLSTZ = {
  "0>1": [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
  "1>0": [[0,0],[1,0],[1,-1],[0,2],[1,2]],
  "1>2": [[0,0],[1,0],[1,-1],[0,2],[1,2]],
  "2>1": [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
  "2>3": [[0,0],[1,0],[1,1],[0,-2],[1,-2]],
  "3>2": [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
  "3>0": [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
  "0>3": [[0,0],[1,0],[1,1],[0,-2],[1,-2]]
};
// 对 I
const SRS_I = {
  "0>1": [[0,0],[-2,0],[1,0],[-2,-1],[1,2]],
  "1>0": [[0,0],[2,0],[-1,0],[2,1],[-1,-2]],
  "1>2": [[0,0],[-1,0],[2,0],[-1,2],[2,-1]],
  "2>1": [[0,0],[1,0],[-2,0],[1,-2],[-2,1]],
  "2>3": [[0,0],[2,0],[-1,0],[2,1],[-1,-2]],
  "3>2": [[0,0],[-2,0],[1,0],[-2,-1],[1,2]],
  "3>0": [[0,0],[1,0],[-2,0],[1,-2],[-2,1]],
  "0>3": [[0,0],[-1,0],[2,0],[-1,2],[2,-1]]
};

function getSrsKicks(type, from, to) {
  const key = `${from}>${to}`;
  if (type === 'I') return SRS_I[key];
  if (type === 'O') return [[0,0]]; // O 无位移
  return SRS_JLSTZ[key];
}

// 使用 SRS 进行旋转
function rotateSRS(clockwise) {
  if (!current) return false;
  const from = current.r;
  const to = (clockwise ? (from + 1) : (from + 3)) % 4;
  const rotated = clockwise ? rotateMatrixCW(current.matrix) : rotateMatrixCCW(current.matrix);
  const kicks = getSrsKicks(current.type, from, to) || [[0,0]];
  for (const [dx, dy] of kicks) {
    const nx = current.x + dx;
    const ny = current.y + dy;
    if (!collides(board, current, nx, ny, rotated)) {
      current.matrix = rotated;
      current.x = nx;
      current.y = ny;
      current.r = to;
      return true;
    }
  }
  return false;
}

// 游戏状态
const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");

const nextCanvas = document.getElementById("next");
const nextCtx = nextCanvas.getContext("2d");

const holdCanvas = document.getElementById("hold");
const holdCtx = holdCanvas.getContext("2d");

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const linesEl = document.getElementById("lines");

const btnStart = document.getElementById("btn-start");
const btnPause = document.getElementById("btn-pause");
const muteChk = document.getElementById("audio-mute");
const volumeRange = document.getElementById("audio-volume");
const btnBgm = document.getElementById("btn-bgm");

let board = createBoard(COLS, ROWS);
let bag = new SevenBag();
let current = null;
let nextType = null;
let holdType = null;
let holdUsedThisTurn = false;

let dropInterval = LEVEL_SPEED[0];
let targetDropInterval = LEVEL_SPEED[0];
let lastDropTime = 0;
let accumulator = 0;
let isPaused = false;
let isGameOver = false;
let isWin = false;

let score = 0;
let level = 1;
let totalLines = 0;

// 升级视觉效果状态
let levelFlashMs = 0; // 屏幕闪光时长
let levelShakeMs = 0; // 轻微震动时长
let levelBannerMs = 0; // 顶部横幅显示时长

// 音频引擎（使用 WebAudio 生成音效与简易背景音乐）
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.enabled = true;
    this.bgmTimer = null;
    this.volume = 0.6;
  }
  ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? this.volume : 0;
    this.master.connect(this.ctx.destination);
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.45;
    this.bgmGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 1.0;
    this.sfxGain.connect(this.master);
  }
  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? this.volume : 0;
  }
  setVolume(v) {
    this.volume = v;
    if (this.master && this.enabled) this.master.gain.value = v;
  }
  now() {
    this.ensureContext();
    return this.ctx.currentTime;
  }
  tone({ freq = 440, dur = 0.1, type = "sine", gain = 0.6, target = this.sfxGain }) {
    try {
      this.ensureContext();
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      // 使用线性包络，避免从/到 0 的指数斜率导致报错
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
      g.gain.linearRampToValueAtTime(0, t0 + dur);
      osc.connect(g);
      if (target) g.connect(target);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (_) { /* ignore audio errors to avoid breaking render */ }
  }
  noise({ dur = 0.12, gain = 0.4 }) {
    try {
      this.ensureContext();
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.6;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const g = this.ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      if (this.sfxGain) g.connect(this.sfxGain);
      src.start();
    } catch (_) { /* ignore */ }
  }
  // SFXs
  move() { this.tone({ freq: 380, dur: 0.05, type: "square", gain: 0.25 }); }
  rotate() { this.tone({ freq: 520, dur: 0.06, type: "triangle", gain: 0.22 }); }
  softDropTick() { this.tone({ freq: 220, dur: 0.025, type: "sine", gain: 0.12 }); }
  hardDrop() { this.tone({ freq: 120, dur: 0.08, type: "sine", gain: 0.35 }); }
  lock() { this.tone({ freq: 180, dur: 0.05, type: "triangle", gain: 0.25 }); }
  hold() { this.tone({ freq: 300, dur: 0.06, type: "triangle", gain: 0.28 }); }
  clearLines(n) {
    if (n <= 0) return;
    const base = n === 1 ? [600] : n === 2 ? [600, 760] : n === 3 ? [600, 760, 900] : [600, 760, 900, 1050];
    let delay = 0;
    base.forEach(f => {
      setTimeout(() => this.tone({ freq: f, dur: 0.09, type: "triangle", gain: 0.45 }), delay);
      delay += 60;
    });
    this.noise({ dur: 0.06, gain: 0.25 });
  }
  death() {
    // 下滑失真+噪声
    this.tone({ freq: 300, dur: 0.25, type: "sawtooth", gain: 0.6 });
    setTimeout(() => this.tone({ freq: 120, dur: 0.35, type: "square", gain: 0.5 }), 120);
    this.noise({ dur: 0.25, gain: 0.35 });
  }
  restart() { this.tone({ freq: 520, dur: 0.12, type: "triangle", gain: 0.5 }); }
  levelUp() {
    const seq = [660, 784, 988, 1320];
    let d = 0;
    seq.forEach(f => { setTimeout(() => this.tone({ freq: f, dur: 0.11, type: "sine", gain: 0.28 }), d); d += 70; });
  }
  // 简易BGM：循环和弦分解
  startBgm() {
    this.ensureContext();
    this.stopBgm();
    const scale = [0, 2, 4, 7, 9]; // 五声音阶 (C大调相对)
    const baseFreq = 220; // A3 作为基准
    let step = 0;
    this.bgmTimer = setInterval(() => {
      const degree = scale[step % scale.length];
      const freq = baseFreq * Math.pow(2, degree / 12);
      this.tone({ freq, dur: 0.18, type: "sine", gain: 0.18, target: this.bgmGain });
      // 叠加一个高八度
      this.tone({ freq: freq * 2, dur: 0.14, type: "triangle", gain: 0.12, target: this.bgmGain });
      step++;
    }, 220);
  }
  stopBgm() {
    if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
  }
}

const audio = new AudioEngine();

function resetGame() {
  board = createBoard(COLS, ROWS);
  bag = new SevenBag();
  score = 0;
  level = 1;
  totalLines = 0;
  dropInterval = LEVEL_SPEED[level - 1];
  targetDropInterval = dropInterval;
  holdType = null;
  holdUsedThisTurn = false;
  isGameOver = false;
  isPaused = false;
  isWin = false;
  nextType = bag.next();
  spawnPiece();
  updateStats();
  audio.restart();
}

function spawnPiece() {
  const type = nextType ?? bag.next();
  current = new Piece(type);
  nextType = bag.next();
  holdUsedThisTurn = false;
  if (collides(board, current, current.x, current.y)) {
    isGameOver = true;
  }
}

function updateStats() {
  scoreEl.textContent = String(score);
  levelEl.textContent = String(level);
  linesEl.textContent = String(totalLines);
}

function collides(grid, piece, nx, ny, matrix = piece.matrix) {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (!matrix[r][c]) continue;
      const x = nx + c;
      const y = ny + r;
      if (x < 0 || x >= COLS || y >= ROWS) return true;
      if (y >= 0 && grid[y][x]) return true;
    }
  }
  return false;
}

function lockPiece() {
  // 检测是否有格子顶出屏幕上方（top-out）
  let toppedOut = false;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (!current.matrix[r][c]) continue;
      const x = current.x + c;
      const y = current.y + r;
      if (y < 0) {
        toppedOut = true;
        continue;
      }
      if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
        board[y][x] = current.type;
      }
    }
  }

  // 顶出则直接判定结束
  if (toppedOut) {
    isGameOver = true;
    return;
  }

  const cleared = clearLines();
  addScoreForLines(cleared);
  levelUpIfNeeded(cleared);
  checkVictory();
  if (cleared > 0) audio.clearLines(cleared); else audio.lock();
  if (!isGameOver) spawnPiece(); else audio.death();
}

function clearLines() {
  let lines = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(cell => cell)) {
      const removed = board.splice(r, 1)[0];
      board.unshift(new Array(COLS).fill(null));
      lines++;
      r++;
    }
  }
  totalLines += lines;
  updateStats();
  return lines;
}

function addScoreForLines(lines) {
  const table = { 0: 0, 1: 100, 2: 300, 3: 500, 4: 800 };
  score += table[lines] * level;
  updateStats();
}

function addScoreSoftDrop(cells) {
  score += cells * 1;
  updateStats();
}

function addScoreHardDrop(cells) {
  score += cells * 2;
  updateStats();
}

function levelUpIfNeeded(linesClearedNow) {
  const prevLevel = level;
  // 每 10 行升一级
  const expectedLevel = Math.min(20, Math.floor(totalLines / 10) + 1);
  if (expectedLevel !== level) {
    level = expectedLevel;
    targetDropInterval = LEVEL_SPEED[Math.min(level - 1, LEVEL_SPEED.length - 1)];
    // 触发升级视觉与音效
    levelFlashMs = 550;
    levelShakeMs = 300;
    levelBannerMs = 900;
    audio.levelUp();
  }
  if (level !== prevLevel) updateStats();
}

// 通关条件：累计消行达到 200 行（等级 20 所需总行数）
function checkVictory() {
  if (!isWin && totalLines >= 200) {
    isWin = true;
    isGameOver = true;
  }
}

// 暂存/交换
function holdSwap() {
  if (holdUsedThisTurn) return;
  if (!current) return;
  const curType = current.type;
  if (!holdType) {
    holdType = curType;
    spawnPiece();
  } else {
    holdType = [curType, current.type = holdType][0];
    current = new Piece(current.type);
  }
  holdUsedThisTurn = true;
  audio.hold();
}

// 渲染
function drawCell(g, x, y, color) {
  g.fillStyle = color;
  g.fillRect(x * BLOCK, y * BLOCK, BLOCK, BLOCK);
  g.strokeStyle = "rgba(255,255,255,0.06)";
  g.lineWidth = 1;
  g.strokeRect(x * BLOCK + 0.5, y * BLOCK + 0.5, BLOCK - 1, BLOCK - 1);
}

function renderBoard(g) {
  g.fillStyle = COLORS.B;
  g.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y][x]) {
        drawCell(g, x, y, COLORS[board[y][x]]);
      } else {
        g.fillStyle = COLORS.B;
        g.fillRect(x * BLOCK, y * BLOCK, BLOCK, BLOCK);
        g.strokeStyle = "#101436";
        g.strokeRect(x * BLOCK + 0.5, y * BLOCK + 0.5, BLOCK - 1, BLOCK - 1);
      }
    }
  }
}

function renderPiece(g, piece) {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (!piece.matrix[r][c]) continue;
      const x = piece.x + c;
      const y = piece.y + r;
      if (y >= 0) drawCell(g, x, y, COLORS[piece.type]);
    }
  }
}

// 旋转尝试：带简易踢墙（左右与上移）
function tryRotatePiece(clockwise) {
  if (!current) return false;
  const rotated = clockwise ? rotateMatrixCW(current.matrix) : rotateMatrixCCW(current.matrix);
  // 踢墙偏移序列：原地、左1、右1、左2、右2、上1
  const kicks = [ [0,0], [-1,0], [1,0], [-2,0], [2,0], [0,-1] ];
  for (const [dx, dy] of kicks) {
    const nx = current.x + dx;
    const ny = current.y + dy;
    if (!collides(board, current, nx, ny, rotated)) {
      current.matrix = rotated;
      current.x = nx;
      current.y = ny;
      return true;
    }
  }
  return false;
}

function ghostDropY(piece) {
  let y = piece.y;
  while (!collides(board, piece, piece.x, y + 1)) y++;
  return y;
}

function renderGhost(g, piece) {
  const y = ghostDropY(piece);
  g.globalAlpha = 0.25;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (!piece.matrix[r][c]) continue;
      const x = piece.x + c;
      const gy = y + r;
      if (gy >= 0) drawCell(g, x, gy, COLORS[piece.type]);
    }
  }
  g.globalAlpha = 1;
}

function renderNext() {
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  if (!nextType) return;
  const m = SHAPES[nextType];
  const cell = 24;
  const ox = 12, oy = 12;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (!m[r][c]) continue;
      nextCtx.fillStyle = COLORS[nextType];
      nextCtx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      nextCtx.strokeStyle = "rgba(255,255,255,0.08)";
      nextCtx.strokeRect(ox + c * cell + 0.5, oy + r * cell + 0.5, cell - 1, cell - 1);
    }
  }
}

function renderHold() {
  holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
  if (!holdType) return;
  const m = SHAPES[holdType];
  const cell = 24;
  const ox = 12, oy = 12;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (!m[r][c]) continue;
      holdCtx.fillStyle = COLORS[holdType];
      holdCtx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      holdCtx.strokeStyle = "rgba(255,255,255,0.08)";
      holdCtx.strokeRect(ox + c * cell + 0.5, oy + r * cell + 0.5, cell - 1, cell - 1);
    }
  }
}

function renderLevelUpEffects() {
  if (levelFlashMs > 0) {
    const t = levelFlashMs / 550; // 0..1
    const alpha = 0.35 * t;
    const grd = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grd.addColorStop(0, `rgba(80,250,123,${alpha})`);
    grd.addColorStop(1, `rgba(93,173,255,${alpha})`);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (levelBannerMs > 0) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const t = 1 - Math.max(0, (levelBannerMs - 200) / 900);
    const y = 40 + Math.sin(t * Math.PI) * 6;
    // 背板
    ctx.fillStyle = "rgba(18,22,51,0.9)";
    ctx.strokeStyle = "#2a2f4a";
    ctx.lineWidth = 2;
    const w = 220, h = 40; const x = canvas.width / 2 - w / 2; const oy = y;
    ctx.fillRect(x, oy, w, h);
    ctx.strokeRect(x + 0.5, oy + 0.5, w - 1, h - 1);
    // 文字
    ctx.fillStyle = "#e9ecf1";
    ctx.font = "bold 18px system-ui, -apple-system, Segoe UI";
    ctx.fillText(`LEVEL UP! Lv ${level}`, canvas.width / 2, oy + h / 2);
    ctx.restore();
  }
}

function renderOverlay() {
  if (!isPaused && !isGameOver) return;
  // 背景遮罩
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 面板
  const panelW = 240;
  const panelH = isGameOver ? 220 : 140;
  const px = (canvas.width - panelW) / 2;
  const py = (canvas.height - panelH) / 2;

  ctx.fillStyle = "#121633";
  ctx.strokeStyle = "#2a2f4a";
  ctx.lineWidth = 2;
  ctx.fillRect(px, py, panelW, panelH);
  ctx.strokeRect(px + 0.5, py + 0.5, panelW - 1, panelH - 1);

  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  if (isPaused && !isGameOver) {
    ctx.fillStyle = "#e9ecf1";
    ctx.font = "bold 22px system-ui, -apple-system, Segoe UI";
    ctx.fillText("已暂停", px + panelW / 2, py + 16);
    ctx.font = "14px system-ui, -apple-system, Segoe UI";
    ctx.fillStyle = "#c6cbe0";
    ctx.fillText("按 P 继续，或按 R 重启", px + panelW / 2, py + 56);
    return;
  }

  // 结束或通关
  const title = isWin ? "通关成功" : "游戏结束";
  const subtitle = isWin ? "恭喜完成全部关卡" : "再试一次吧";
  ctx.fillStyle = isWin ? "#50fa7b" : "#ff6b6b";
  ctx.font = "bold 22px system-ui, -apple-system, Segoe UI";
  ctx.fillText(title, px + panelW / 2, py + 16);
  ctx.font = "14px system-ui, -apple-system, Segoe UI";
  ctx.fillStyle = "#c6cbe0";
  ctx.fillText(subtitle, px + panelW / 2, py + 48);

  // 统计
  ctx.textAlign = "left";
  const sx = px + 24;
  let sy = py + 78;
  ctx.fillStyle = "#9aa3bf";
  ctx.fillText("分数:", sx, sy); ctx.fillStyle = "#e9ecf1"; ctx.fillText(String(score), sx + 56, sy);
  sy += 22; ctx.fillStyle = "#9aa3bf";
  ctx.fillText("等级:", sx, sy); ctx.fillStyle = "#e9ecf1"; ctx.fillText(String(level), sx + 56, sy);
  sy += 22; ctx.fillStyle = "#9aa3bf";
  ctx.fillText("消行:", sx, sy); ctx.fillStyle = "#e9ecf1"; ctx.fillText(String(totalLines), sx + 56, sy);

  // 提示
  ctx.textAlign = "center";
  ctx.fillStyle = "#c6cbe0";
  ctx.fillText("按 R 重启", px + panelW / 2, py + panelH - 32);
}

function render() {
  // 轻微震动效果
  ctx.save();
  if (levelShakeMs > 0) {
    const t = Math.min(1, levelShakeMs / 300);
    const amp = 3 * t;
    ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
  }

  renderBoard(ctx);
  if (current) {
    renderGhost(ctx, current);
    renderPiece(ctx, current);
  }
  ctx.restore();

  // 升级闪光与横幅
  renderLevelUpEffects();

  renderNext();
  renderHold();
  renderOverlay();
}

// 主循环
let lastTime = 0;
function update(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const delta = timestamp - lastTime;
  lastTime = timestamp;

  if (!isPaused && !isGameOver) {
    accumulator += delta;
    // 平滑过渡 dropInterval 到目标值
    dropInterval += (targetDropInterval - dropInterval) * 0.12;
    while (accumulator >= dropInterval) {
      accumulator -= dropInterval;
      softStep();
    }
  }

  // 递减视觉效果计时器
  if (levelFlashMs > 0) levelFlashMs = Math.max(0, levelFlashMs - delta);
  if (levelShakeMs > 0) levelShakeMs = Math.max(0, levelShakeMs - delta);
  if (levelBannerMs > 0) levelBannerMs = Math.max(0, levelBannerMs - delta);

  render();
  requestAnimationFrame(update);
}

function softStep() {
  if (!current) return;
  if (!collides(board, current, current.x, current.y + 1)) {
    current.y += 1;
  } else {
    lockPiece();
  }
}

// 输入
document.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === "p") {
    isPaused = !isPaused;
    return;
  }
  if (k === "r") {
    resetGame();
    return;
  }
  if (isPaused || isGameOver || !current) return;

  if (k === "arrowleft") {
    if (!collides(board, current, current.x - 1, current.y)) { current.x -= 1; audio.move(); }
  } else if (k === "arrowright") {
    if (!collides(board, current, current.x + 1, current.y)) { current.x += 1; audio.move(); }
  } else if (k === "arrowdown") {
    if (!collides(board, current, current.x, current.y + 1)) {
      current.y += 1;
      addScoreSoftDrop(1);
      audio.softDropTick();
    }
  } else if (k === "z") {
    if (rotateSRS(false)) audio.rotate();
  } else if (k === "x") {
    if (rotateSRS(true)) audio.rotate();
  } else if (k === " ") {
    e.preventDefault();
    let cells = 0;
    while (!collides(board, current, current.x, current.y + 1)) {
      current.y += 1;
      cells++;
    }
    addScoreHardDrop(cells);
    audio.hardDrop();
    lockPiece();
  } else if (k === "c") {
    holdSwap();
  }
});

btnStart.addEventListener("click", () => resetGame());
btnPause.addEventListener("click", () => { isPaused = !isPaused; });

// 交互后解锁音频，并控制BGM、静音与音量
function resumeAudio() {
  try { audio.ensureContext(); if (audio.ctx.state === "suspended") audio.ctx.resume(); } catch (_) {}
}
document.addEventListener("keydown", resumeAudio, { once: false });
document.addEventListener("click", resumeAudio, { once: false });

btnBgm.addEventListener("click", () => {
  resumeAudio();
  if (audio.bgmTimer) audio.stopBgm(); else audio.startBgm();
});
muteChk.addEventListener("change", () => audio.setEnabled(!muteChk.checked));
volumeRange.addEventListener("input", () => audio.setVolume(parseFloat(volumeRange.value)));

// 启动时不自动播放BGM，等待用户点击开启

// 启动
resetGame();
requestAnimationFrame(update);


