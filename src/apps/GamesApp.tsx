import { Bomb, Flag, Gamepad2, Grid3X3, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';

type GameTab = '2048' | 'snake' | 'mines' | 'ttt';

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

export function GamesApp() {
  const [tab, setTab] = useState<GameTab>('2048');

  // 2048
  const [board2048, setBoard2048] = useState<number[][]>(init2048);
  const [score2048, setScore2048] = useState(0);

  // Snake
  const [snake, setSnake] = useState<[number, number][]>([[5, 5], [5, 4], [5, 3]]);
  const [dir, setDir] = useState<[number, number]>([0, 1]);
  const [food, setFood] = useState<[number, number]>([2, 8]);
  const [snakeAlive, setSnakeAlive] = useState(false);
  const [snakeScore, setSnakeScore] = useState(0);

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
      setBoard2048(spawnTile(g));
      setScore2048((s) => s + gain);
    }
  };

  useEffect(() => {
    if (!snakeAlive || tab !== 'snake') return;
    const id = window.setInterval(() => {
      setSnake((prev) => {
        const head: [number, number] = [prev[0][0] + dir[0], prev[0][1] + dir[1]];
        if (head[0] < 0 || head[0] >= 12 || head[1] < 0 || head[1] >= 12 || prev.some(([r, c]) => r === head[0] && c === head[1])) {
          setSnakeAlive(false);
          return prev;
        }
        const ate = head[0] === food[0] && head[1] === food[1];
        const next = ate ? [head, ...prev] : [head, ...prev.slice(0, -1)];
        if (ate) {
          setSnakeScore((s) => s + 10);
          setFood([Math.floor(Math.random() * 12), Math.floor(Math.random() * 12)]);
        }
        return next;
      });
    }, 190);
    return () => window.clearInterval(id);
  }, [snakeAlive, dir, food, tab]);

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

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: '2048' as const, label: '2048' },
          { id: 'snake' as const, label: 'Snake' },
          { id: 'mines' as const, label: 'Campo Minado' },
          { id: 'ttt' as const, label: 'Jogo da Velha' },
        ].map((g) => (
          <button key={g.id} type="button" className={`yaru-btn ${tab === g.id ? 'primary' : ''}`} style={{ padding: '6px 10px', fontSize: 12, flexShrink: 0 }} onClick={() => setTab(g.id)}>
            <Gamepad2 size={13} /> {g.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === '2048' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong className="mono">Pontos: {score2048}</strong>
              <button type="button" className="yaru-btn" onClick={() => { setBoard2048(init2048()); setScore2048(0); }}>
                <RotateCcw size={13} /> Reiniciar
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, width: '100%', maxWidth: 280, background: '#18181B', padding: 8, borderRadius: 12 }}>
              {board2048.flat().map((v, idx) => (
                <div key={idx} className="mono" style={{ height: 58, borderRadius: 8, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: v >= 100 ? 18 : 22, background: v ? '#E95420' : '#27272A', color: '#fff', opacity: v ? Math.min(1, 0.45 + Math.log2(v) * 0.08) : 1 }}>
                  {v || ''}
                </div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 56px)', gap: 6 }}>
              <div />
              <button type="button" className="yaru-btn primary" onClick={() => move2048('up')}>↑</button>
              <div />
              <button type="button" className="yaru-btn primary" onClick={() => move2048('left')}>←</button>
              <button type="button" className="yaru-btn primary" onClick={() => move2048('down')}>↓</button>
              <button type="button" className="yaru-btn primary" onClick={() => move2048('right')}>→</button>
            </div>
          </div>
        )}

        {tab === 'snake' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong className="mono">Pontos: {snakeScore}</strong>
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 2, width: '100%', maxWidth: 264, aspectRatio: '1/1', background: '#09090B', padding: 6, borderRadius: 10 }}>
              {Array.from({ length: 144 }, (_, i) => {
                const r = Math.floor(i / 12);
                const c = i % 12;
                const isSnake = snake.some(([sr, sc]) => sr === r && sc === c);
                const isFood = food[0] === r && food[1] === c;
                return <div key={i} style={{ borderRadius: 3, background: isSnake ? '#22C55E' : isFood ? '#EF4444' : '#18181B' }} />;
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 56px)', gap: 6 }}>
              <div />
              <button type="button" className="yaru-btn primary" onClick={() => setDir([-1, 0])}>↑</button>
              <div />
              <button type="button" className="yaru-btn primary" onClick={() => setDir([0, -1])}>←</button>
              <button type="button" className="yaru-btn primary" onClick={() => setDir([1, 0])}>↓</button>
              <button type="button" className="yaru-btn primary" onClick={() => setDir([0, 1])}>→</button>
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
