import { Bomb, Flag, Gamepad2, Grid3X3, RotateCcw, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';

type GameTab = '2048' | 'snake' | 'tetris' | 'memory' | 'mines' | 'ttt';

const HIGHSCORE_KEY = 'ubuntu_games_highscores_v1';

interface HighScores {
  s2048: number;
  snake: number;
  tetris: number;
  memoryMoves: number;
}

function loadHighScores(): HighScores {
  try {
    const raw = localStorage.getItem(HIGHSCORE_KEY);
    if (raw) return { s2048: 0, snake: 0, tetris: 0, memoryMoves: 0, ...JSON.parse(raw) };
  } catch {}
  return { s2048: 0, snake: 0, tetris: 0, memoryMoves: 0 };
}

function spawnTile(grid: number[][]): number[][] {
  const empty: [number, number][] = [];
  grid.forEach((row, r) => row.forEach((v, c) => { if (v === 0) empty.push([r, c]); }));
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const copy = grid.map((row) => [...row]);
  copy[r][c] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function init2048(): number[][] {
  return spawnTile(spawnTile(Array.from({ length: 4 }, () => [0, 0, 0, 0])));
}

function slideRowLeft(row: number[]): { row: number[]; gain: number } {
  const nums = row.filter((x) => x !== 0);
  const out: number[] = [];
  let gain = 0;
  for (let i = 0; i < nums.length; i++) {
    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
      const merged = nums[i] * 2;
      out.push(merged);
      gain += merged;
      i++;
    } else {
      out.push(nums[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { row: out, gain };
}

interface MineCell {
  mine: boolean;
  open: boolean;
  flag: boolean;
  adj: number;
}

function createMinesBoard(): MineCell[][] {
  const size = 8;
  const b: MineCell[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({ mine: false, open: false, flag: false, adj: 0 })),
  );
  let placed = 0;
  while (placed < 10) {
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    if (!b[r][c].mine) {
      b[r][c].mine = true;
      placed++;
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (b[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && b[nr][nc].mine) count++;
        }
      }
      b[r][c].adj = count;
    }
  }
  return b;
}

// Tetris
const TETRIS_W = 10;
const TETRIS_H = 16;
const TETROMINOES = [
  { shape: [[1, 1, 1, 1]], color: '#06B6D4' },
  { shape: [[1, 1], [1, 1]], color: '#FACC15' },
  { shape: [[0, 1, 0], [1, 1, 1]], color: '#A855F7' },
  { shape: [[1, 0, 0], [1, 1, 1]], color: '#3B82F6' },
  { shape: [[0, 0, 1], [1, 1, 1]], color: '#E95420' },
  { shape: [[0, 1, 1], [1, 1, 0]], color: '#22C55E' },
  { shape: [[1, 1, 0], [0, 1, 1]], color: '#EF4444' },
];

function emptyTetrisBoard(): (string | null)[][] {
  return Array.from({ length: TETRIS_H }, () => Array(TETRIS_W).fill(null));
}

function randomPiece() {
  const p = TETROMINOES[Math.floor(Math.random() * TETROMINOES.length)];
  return { shape: p.shape.map((r) => [...r]), color: p.color, r: 0, c: 3 };
}

function rotateMatrix(mat: number[][]): number[][] {
  const rows = mat.length;
  const cols = mat[0].length;
  const out = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) out[c][rows - 1 - r] = mat[r][c];
  }
  return out;
}

function fitsPiece(board: (string | null)[][], shape: number[][], r0: number, c0: number): boolean {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nr = r0 + r;
      const nc = c0 + c;
      if (nr < 0 || nr >= TETRIS_H || nc < 0 || nc >= TETRIS_W) return false;
      if (board[nr][nc]) return false;
    }
  }
  return true;
}

// Memory
const MEM_EMOJIS = ['🐧', '🦊', '🚀', '💻', '🔥', '⚡', '🐳', '🔒'];
function createMemoryDeck() {
  const deck = [...MEM_EMOJIS, ...MEM_EMOJIS]
    .map((emoji, idx) => ({ id: idx, emoji, flipped: false, matched: false, sort: Math.random() }))
    .sort((a, b) => a.sort - b.sort)
    .map(({ sort: _s, ...rest }) => rest);
  return deck;
}

export function GamesApp() {
  const { triggerHaptic } = useUbuntu();
  const [tab, setTab] = useState<GameTab>('2048');
  const [scores, setScores] = useState<HighScores>(loadHighScores);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HIGHSCORE_KEY, JSON.stringify(scores));
    } catch {}
  }, [scores]);

  // 2048
  const [board2048, setBoard2048] = useState<number[][]>(init2048);
  const [score2048, setScore2048] = useState(0);

  // Snake
  const [snake, setSnake] = useState<[number, number][]>([[5, 5], [5, 4], [5, 3]]);
  const [dir, setDir] = useState<[number, number]>([0, 1]);
  const [food, setFood] = useState<[number, number]>([2, 8]);
  const [snakeAlive, setSnakeAlive] = useState(false);
  const [snakeScore, setSnakeScore] = useState(0);

  // Tetris
  const [tBoard, setTBoard] = useState<(string | null)[][]>(emptyTetrisBoard);
  const [tPiece, setTPiece] = useState(randomPiece);
  const [tRunning, setTRunning] = useState(false);
  const [tScore, setTScore] = useState(0);

  // Memory
  const [memDeck, setMemDeck] = useState(createMemoryDeck);
  const [memOpen, setMemOpen] = useState<number[]>([]);
  const [memMoves, setMemMoves] = useState(0);

  // Minesweeper
  const [mines, setMines] = useState<MineCell[][]>(createMinesBoard);
  const [flagMode, setFlagMode] = useState(false);
  const [mineStatus, setMineStatus] = useState<'play' | 'won' | 'lost'>('play');

  // Tic Tac Toe
  const [ttt, setTtt] = useState<(string | null)[]>(Array(9).fill(null));

  const move2048 = (d: 'left' | 'right' | 'up' | 'down') => {
    let gain = 0;
    let moved = false;
    const g = board2048.map((r) => [...r]);

    const applyRow = (vals: number[]) => {
      const res = slideRowLeft(vals);
      gain += res.gain;
      if (res.row.some((v, idx) => v !== vals[idx])) moved = true;
      return res.row;
    };

    if (d === 'left') {
      for (let r = 0; r < 4; r++) g[r] = applyRow(g[r]);
    } else if (d === 'right') {
      for (let r = 0; r < 4; r++) g[r] = applyRow([...g[r]].reverse()).reverse();
    } else if (d === 'up') {
      for (let c = 0; c < 4; c++) {
        const col = applyRow([g[0][c], g[1][c], g[2][c], g[3][c]]);
        for (let r = 0; r < 4; r++) g[r][c] = col[r];
      }
    } else {
      for (let c = 0; c < 4; c++) {
        const col = applyRow([g[3][c], g[2][c], g[1][c], g[0][c]]).reverse();
        for (let r = 0; r < 4; r++) g[r][c] = col[r];
      }
    }

    if (moved) {
      triggerHaptic('light');
      setBoard2048(spawnTile(g));
      setScore2048((s) => {
        const next = s + gain;
        setScores((hs) => (next > hs.s2048 ? { ...hs, s2048: next } : hs));
        return next;
      });
    }
  };

  useEffect(() => {
    if (!snakeAlive || tab !== 'snake') return;
    const id = window.setInterval(() => {
      setSnake((prev) => {
        const head: [number, number] = [prev[0][0] + dir[0], prev[0][1] + dir[1]];
        if (head[0] < 0 || head[0] >= 12 || head[1] < 0 || head[1] >= 12 || prev.some(([r, c]) => r === head[0] && c === head[1])) {
          setSnakeAlive(false);
          triggerHaptic('error');
          return prev;
        }
        const ate = head[0] === food[0] && head[1] === food[1];
        const next = ate ? [head, ...prev] : [head, ...prev.slice(0, -1)];
        if (ate) {
          triggerHaptic('light');
          setSnakeScore((s) => {
            const ns = s + 10;
            setScores((hs) => (ns > hs.snake ? { ...hs, snake: ns } : hs));
            return ns;
          });
          setFood([Math.floor(Math.random() * 12), Math.floor(Math.random() * 12)]);
        }
        return next;
      });
    }, 185);
    return () => window.clearInterval(id);
  }, [snakeAlive, dir, food, tab, triggerHaptic]);

  // Tetris tick
  const lockAndSpawnTetris = (board: (string | null)[][], piece: typeof tPiece) => {
    const merged = board.map((r) => [...r]);
    for (let r = 0; r < piece.shape.length; r++) {
      for (let c = 0; c < piece.shape[r].length; c++) {
        if (piece.shape[r][c] && piece.r + r >= 0 && piece.r + r < TETRIS_H) {
          merged[piece.r + r][piece.c + c] = piece.color;
        }
      }
    }
    const kept = merged.filter((row) => row.some((cell) => cell === null));
    const cleared = TETRIS_H - kept.length;
    while (kept.length < TETRIS_H) kept.unshift(Array(TETRIS_W).fill(null));
    if (cleared > 0) {
      triggerHaptic('success');
      const gain = cleared * cleared * 100;
      setTScore((s) => {
        const ns = s + gain;
        setScores((hs) => (ns > hs.tetris ? { ...hs, tetris: ns } : hs));
        return ns;
      });
    }
    const nextP = randomPiece();
    setTBoard(kept);
    if (!fitsPiece(kept, nextP.shape, nextP.r, nextP.c)) {
      setTRunning(false);
    } else {
      setTPiece(nextP);
    }
  };

  useEffect(() => {
    if (!tRunning || tab !== 'tetris') return;
    const id = window.setInterval(() => {
      if (fitsPiece(tBoard, tPiece.shape, tPiece.r + 1, tPiece.c)) {
        setTPiece((p) => ({ ...p, r: p.r + 1 }));
      } else {
        lockAndSpawnTetris(tBoard, tPiece);
      }
    }, 450);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tRunning, tab, tBoard, tPiece]);

  const flipMemCard = (idx: number) => {
    if (memOpen.length >= 2 || memDeck[idx].flipped || memDeck[idx].matched) return;
    const nextDeck = memDeck.map((c, i) => (i === idx ? { ...c, flipped: true } : c));
    const nextOpen = [...memOpen, idx];
    setMemDeck(nextDeck);
    setMemOpen(nextOpen);
    if (nextOpen.length === 2) {
      const nextMoves = memMoves + 1;
      setMemMoves(nextMoves);
      const [a, b] = nextOpen;
      if (nextDeck[a].emoji === nextDeck[b].emoji) {
        triggerHaptic('success');
        window.setTimeout(() => {
          setMemDeck((cur) => {
            const updated = cur.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
            if (updated.every((c) => c.matched)) {
              setScores((hs) =>
                hs.memoryMoves === 0 || nextMoves < hs.memoryMoves ? { ...hs, memoryMoves: nextMoves } : hs,
              );
            }
            return updated;
          });
          setMemOpen([]);
        }, 300);
      } else {
        window.setTimeout(() => {
          setMemDeck((cur) => cur.map((c, i) => (i === a || i === b ? { ...c, flipped: false } : c)));
          setMemOpen([]);
        }, 650);
      }
    }
  };

  const clickMineCell = (r: number, c: number) => {
    if (mineStatus !== 'play') return;
    const next = mines.map((row) => row.map((cell) => ({ ...cell })));
    const cell = next[r][c];
    if (cell.open) return;
    if (flagMode) {
      cell.flag = !cell.flag;
      setMines(next);
      return;
    }
    if (cell.flag) return;
    if (cell.mine) {
      next.forEach((row) => row.forEach((x) => { if (x.mine) x.open = true; }));
      setMines(next);
      setMineStatus('lost');
      return;
    }
    const flood = (rr: number, cc: number) => {
      if (rr < 0 || rr >= 8 || cc < 0 || cc >= 8) return;
      const cur = next[rr][cc];
      if (cur.open || cur.mine || cur.flag) return;
      cur.open = true;
      if (cur.adj === 0) {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) flood(rr + dr, cc + dc);
      }
    };
    flood(r, c);
    const closedSafe = next.flat().filter((x) => !x.mine && !x.open).length;
    setMines(next);
    if (closedSafe === 0) setMineStatus('won');
  };

  const tttWinner = (() => {
    const wins = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    for (const [a, b, c] of wins) {
      if (ttt[a] && ttt[a] === ttt[b] && ttt[a] === ttt[c]) return ttt[a];
    }
    return ttt.every(Boolean) ? 'Empate' : null;
  })();

  const playTtt = (idx: number) => {
    if (ttt[idx] || tttWinner) return;
    const next = [...ttt];
    next[idx] = 'X';
    const empty = next.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
    const hasWin = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]].some(([a, b, c]) => next[a] && next[a] === next[b] && next[a] === next[c]);
    if (!hasWin && empty.length > 0) {
      const pick = empty.includes(4) ? 4 : empty[Math.floor(Math.random() * empty.length)];
      next[pick] = 'O';
    }
    setTtt(next);
  };

  const handleTouchDir = (onDir: (d: 'left' | 'right' | 'up' | 'down') => void) => ({
    onTouchStart: (e: React.TouchEvent) => {
      swipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const st = swipeRef.current;
      swipeRef.current = null;
      if (!st) return;
      const dx = e.changedTouches[0].clientX - st.x;
      const dy = e.changedTouches[0].clientY - st.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) onDir(dx > 0 ? 'right' : 'left');
      else onDir(dy > 0 ? 'down' : 'up');
    },
  });

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <div style={{ display: 'flex', gap: 5, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: '2048' as const, label: '2048' },
          { id: 'snake' as const, label: 'Snake' },
          { id: 'tetris' as const, label: 'Tetris' },
          { id: 'memory' as const, label: 'Memória' },
          { id: 'mines' as const, label: 'Campo Minado' },
          { id: 'ttt' as const, label: 'Velha' },
        ].map((g) => (
          <button key={g.id} type="button" className={`yaru-btn ${tab === g.id ? 'primary' : ''}`} style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }} onClick={() => setTab(g.id)}>
            <Gamepad2 size={12} /> {g.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === '2048' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 12.5 }}>
                <strong>{score2048}</strong> pts • <Trophy size={12} color="#FBBF24" /> {scores.s2048}
              </span>
              <button type="button" className="yaru-btn" onClick={() => { setBoard2048(init2048()); setScore2048(0); }}>
                <RotateCcw size={13} /> Reiniciar
              </button>
            </div>
            <div
              {...handleTouchDir(move2048)}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, width: '100%', maxWidth: 280, background: '#18181B', padding: 8, borderRadius: 12, touchAction: 'none' }}
            >
              {board2048.flat().map((v, idx) => (
                <div key={idx} className="mono" style={{ height: 58, borderRadius: 8, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: v >= 100 ? 18 : 22, background: v ? '#E95420' : '#27272A', color: '#fff', opacity: v ? Math.min(1, 0.45 + Math.log2(v) * 0.08) : 1 }}>
                  {v || ''}
                </div>
              ))}
            </div>
            <span style={{ fontSize: 11, color: 'var(--yaru-text-dim)' }}>Arraste no tabuleiro para mover</span>
          </div>
        )}

        {tab === 'snake' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 12.5 }}>
                <strong>{snakeScore}</strong> pts • <Trophy size={12} color="#FBBF24" /> {scores.snake}
              </span>
              <button
                type="button"
                className="yaru-btn primary"
                onClick={() => {
                  setSnake([[5, 5], [5, 4], [5, 3]]);
                  setDir([0, 1]);
                  setSnakeScore(0);
                  setSnakeAlive(true);
                }}
              >
                {snakeAlive ? 'Reiniciar' : 'Jogar'}
              </button>
            </div>
            <div
              {...handleTouchDir((d) => {
                if (d === 'up' && dir[0] !== 1) setDir([-1, 0]);
                if (d === 'down' && dir[0] !== -1) setDir([1, 0]);
                if (d === 'left' && dir[1] !== 1) setDir([0, -1]);
                if (d === 'right' && dir[1] !== -1) setDir([0, 1]);
              })}
              style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 2, width: '100%', maxWidth: 264, aspectRatio: '1/1', background: '#09090B', padding: 6, borderRadius: 10, touchAction: 'none' }}
            >
              {Array.from({ length: 144 }, (_, i) => {
                const r = Math.floor(i / 12);
                const c = i % 12;
                const isSnake = snake.some(([sr, sc]) => sr === r && sc === c);
                const isFood = food[0] === r && food[1] === c;
                return <div key={i} style={{ borderRadius: 3, background: isSnake ? '#22C55E' : isFood ? '#EF4444' : '#18181B' }} />;
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 52px)', gap: 5 }}>
              <div />
              <button type="button" className="yaru-btn primary" onClick={() => dir[0] !== 1 && setDir([-1, 0])}>↑</button>
              <div />
              <button type="button" className="yaru-btn primary" onClick={() => dir[1] !== 1 && setDir([0, -1])}>←</button>
              <button type="button" className="yaru-btn primary" onClick={() => dir[0] !== -1 && setDir([1, 0])}>↓</button>
              <button type="button" className="yaru-btn primary" onClick={() => dir[1] !== -1 && setDir([0, 1])}>→</button>
            </div>
          </div>
        )}

        {tab === 'tetris' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 12.5 }}>
                <strong>{tScore}</strong> pts • <Trophy size={12} color="#FBBF24" /> {scores.tetris}
              </span>
              <button
                type="button"
                className="yaru-btn primary"
                onClick={() => {
                  setTBoard(emptyTetrisBoard());
                  setTPiece(randomPiece());
                  setTScore(0);
                  setTRunning(true);
                }}
              >
                {tRunning ? 'Reiniciar' : 'Iniciar'}
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${TETRIS_W}, 1fr)`, gap: 2, width: '100%', maxWidth: 230, background: '#09090B', padding: 6, borderRadius: 10 }}>
              {Array.from({ length: TETRIS_H }, (_, r) =>
                Array.from({ length: TETRIS_W }, (_, c) => {
                  const pr = r - tPiece.r;
                  const pc = c - tPiece.c;
                  const inPiece =
                    pr >= 0 && pr < tPiece.shape.length && pc >= 0 && pc < tPiece.shape[0].length && tPiece.shape[pr][pc] === 1;
                  const color = inPiece ? tPiece.color : tBoard[r][c] || '#18181B';
                  return <div key={`${r}_${c}`} style={{ aspectRatio: '1/1', borderRadius: 2, background: color }} />;
                }),
              )}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="yaru-btn primary" onClick={() => fitsPiece(tBoard, tPiece.shape, tPiece.r, tPiece.c - 1) && setTPiece((p) => ({ ...p, c: p.c - 1 }))}>←</button>
              <button type="button" className="yaru-btn primary" onClick={() => {
                const rot = rotateMatrix(tPiece.shape);
                if (fitsPiece(tBoard, rot, tPiece.r, tPiece.c)) setTPiece((p) => ({ ...p, shape: rot }));
              }}>↻</button>
              <button type="button" className="yaru-btn primary" onClick={() => {
                let nr = tPiece.r;
                while (fitsPiece(tBoard, tPiece.shape, nr + 1, tPiece.c)) nr++;
                lockAndSpawnTetris(tBoard, { ...tPiece, r: nr });
              }}>⤓</button>
              <button type="button" className="yaru-btn primary" onClick={() => fitsPiece(tBoard, tPiece.shape, tPiece.r, tPiece.c + 1) && setTPiece((p) => ({ ...p, c: p.c + 1 }))}>→</button>
            </div>
          </div>
        )}

        {tab === 'memory' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 12.5 }}>
                Jogadas: <strong>{memMoves}</strong> {scores.memoryMoves > 0 ? `• Recorde: ${scores.memoryMoves}` : ''}
              </span>
              <button type="button" className="yaru-btn" onClick={() => { setMemDeck(createMemoryDeck()); setMemOpen([]); setMemMoves(0); }}>
                <RotateCcw size={13} /> Novo
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, width: '100%', maxWidth: 280 }}>
              {memDeck.map((card, idx) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => flipMemCard(idx)}
                  style={{
                    height: 60,
                    borderRadius: 12,
                    border: '1px solid var(--yaru-border)',
                    background: card.matched ? 'rgba(34,197,94,0.22)' : card.flipped ? '#32323D' : 'linear-gradient(135deg, #E95420, #77216F)',
                    fontSize: 26,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {card.flipped || card.matched ? card.emoji : '?'}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'mines' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{mineStatus === 'won' ? 'Você venceu!' : mineStatus === 'lost' ? 'Bomba!' : 'Campo Minado 8x8'}</strong>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className={`yaru-btn ${flagMode ? 'primary' : ''}`} style={{ fontSize: 12 }} onClick={() => setFlagMode((f) => !f)}>
                  <Flag size={13} /> Bandeira
                </button>
                <button type="button" className="yaru-btn" style={{ fontSize: 12 }} onClick={() => { setMines(createMinesBoard()); setMineStatus('play'); }}>
                  <RotateCcw size={13} />
                </button>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 4, width: '100%', maxWidth: 300 }}>
              {mines.map((row, r) => row.map((cell, c) => (
                <button
                  key={`${r}_${c}`}
                  type="button"
                  className="mono"
                  onClick={() => clickMineCell(r, c)}
                  style={{
                    height: 34,
                    borderRadius: 6,
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: cell.open ? (cell.mine ? '#DC2626' : '#1E293B') : '#334155',
                    fontWeight: 700,
                    fontSize: 13,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {cell.open ? (cell.mine ? <Bomb size={14} /> : cell.adj || '') : cell.flag ? '🚩' : ''}
                </button>
              )))}
            </div>
          </div>
        )}

        {tab === 'ttt' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Grid3X3 size={15} /> {tttWinner ? `Resultado: ${tttWinner}` : 'Sua vez (X)'}
              </strong>
              <button type="button" className="yaru-btn" onClick={() => setTtt(Array(9).fill(null))}>
                <RotateCcw size={13} /> Novo Jogo
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 80px)', gap: 8 }}>
              {ttt.map((val, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="mono"
                  onClick={() => playTtt(idx)}
                  style={{ height: 80, borderRadius: 12, border: '1px solid var(--yaru-border)', background: 'var(--yaru-surface-elevated)', fontSize: 32, fontWeight: 800, color: val === 'X' ? '#E95420' : '#38BDF8' }}
                >
                  {val || ''}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
