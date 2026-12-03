import { CheckCircle2, Flame, Pause, Play, Plus, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cancelNativeNotification, scheduleNativeNotification } from '../os/nativeSystem';
import { useUbuntu } from '../os/useUbuntuStore';

const STORAGE_KEY = 'ubuntu_habits_v1';
const POMODORO_NOTIF_ID = 'habits_pomodoro';

interface HabitItem {
  id: string;
  name: string;
  emoji: string;
  dates: string[];
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function dayOffsetIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function calcStreak(dates: string[]): number {
  const set = new Set(dates);
  let streak = 0;
  let offset = set.has(todayIso()) ? 0 : 1;
  while (set.has(dayOffsetIso(offset))) {
    streak++;
    offset++;
  }
  return streak;
}

const STARTER_HABITS: HabitItem[] = [
  { id: 'h1', name: 'Estudar Linux / Código', emoji: '🐧', dates: [dayOffsetIso(2), dayOffsetIso(1)] },
  { id: 'h2', name: 'Beber 2L de Água', emoji: '💧', dates: [todayIso()] },
  { id: 'h3', name: 'Leitura 20 min', emoji: '📖', dates: [] },
];

function loadHabits(): HabitItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return STARTER_HABITS;
    return JSON.parse(raw) as HabitItem[];
  } catch {
    return STARTER_HABITS;
  }
}

export function HabitsApp() {
  const { setLiveActivity, showToast, guestMode } = useUbuntu();
  const [tab, setTab] = useState<'habits' | 'pomodoro'>('habits');
  const [habits, setHabits] = useState<HabitItem[]>(loadHabits);
  const [newName, setNewName] = useState('');
  const [newEmoji, setNewEmoji] = useState('✅');

  // Pomodoro Pro
  const [focusMin, setFocusMin] = useState(25);
  const [breakMin, setBreakMin] = useState(5);
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(habits));
    } catch {
      // ignore
    }
  }, [habits, guestMode]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          const nextMode = mode === 'focus' ? 'break' : 'focus';
          setMode(nextMode);
          setLiveActivity(null);
          showToast(mode === 'focus' ? 'Pomodoro concluído! Hora da pausa.' : 'Pausa finalizada! Hora de focar.');
          return (nextMode === 'focus' ? focusMin : breakMin) * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, focusMin, breakMin, setLiveActivity, showToast]);

  useEffect(() => {
    if (running) {
      const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
      const ss = String(secondsLeft % 60).padStart(2, '0');
      setLiveActivity({
        kind: 'timer',
        label: `${mode === 'focus' ? 'Foco' : 'Pausa'} ${mm}:${ss}`,
        appId: 'habits',
      });
    }
  }, [running, secondsLeft, mode, setLiveActivity]);

  useEffect(() => {
    return () => {
      void cancelNativeNotification(POMODORO_NOTIF_ID);
      setLiveActivity(null);
    };
  }, [setLiveActivity]);

  const togglePomodoro = () => {
    if (running) {
      setRunning(false);
      setLiveActivity(null);
      void cancelNativeNotification(POMODORO_NOTIF_ID);
    } else {
      setRunning(true);
      void scheduleNativeNotification({
        id: POMODORO_NOTIF_ID,
        title: mode === 'focus' ? 'Pomodoro Concluído!' : 'Pausa Finalizada!',
        body: mode === 'focus' ? 'Bom trabalho! Faça uma pausa.' : 'Hora de voltar ao foco no Ubuntu.',
        delaySeconds: Math.max(2, secondsLeft),
      });
    }
  };

  const resetPomodoro = (nextMode: 'focus' | 'break' = mode) => {
    setRunning(false);
    setMode(nextMode);
    setSecondsLeft((nextMode === 'focus' ? focusMin : breakMin) * 60);
    setLiveActivity(null);
    void cancelNativeNotification(POMODORO_NOTIF_ID);
  };

  const last28Days = useMemo(() => {
    const out: { iso: string; count: number }[] = [];
    for (let i = 27; i >= 0; i--) {
      const iso = dayOffsetIso(i);
      const count = habits.filter((h) => h.dates.includes(iso)).length;
      out.push({ iso, count });
    }
    return out;
  }, [habits]);

  const today = todayIso();

  const toggleHabitToday = (id: string) => {
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== id) return h;
        const done = h.dates.includes(today);
        return {
          ...h,
          dates: done ? h.dates.filter((d) => d !== today) : [...h.dates, today],
        };
      }),
    );
  };

  const addHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setHabits((prev) => [
      ...prev,
      { id: `h_${Date.now().toString(36)}`, name: newName.trim(), emoji: newEmoji.trim() || '✅', dates: [] },
    ]);
    setNewName('');
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
        <button type="button" className={`yaru-btn ${tab === 'habits' ? 'primary' : ''}`} style={{ flex: 1 }} onClick={() => setTab('habits')}>
          <CheckCircle2 size={14} /> Hábitos & Streaks
        </button>
        <button type="button" className={`yaru-btn ${tab === 'pomodoro' ? 'primary' : ''}`} style={{ flex: 1 }} onClick={() => setTab('pomodoro')}>
          <Timer size={14} /> Pomodoro Pro
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === 'habits' ? (
          <>
            <form onSubmit={addHabit} className="yaru-card" style={{ display: 'flex', gap: 6 }}>
              <input className="yaru-input" style={{ width: 48, textAlign: 'center', fontSize: 16 }} value={newEmoji} onChange={(e) => setNewEmoji(e.target.value)} />
              <input className="yaru-input" style={{ flex: 1, fontSize: 14 }} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Novo hábito diário..." />
              <button type="submit" className="yaru-btn primary"><Plus size={14} /></button>
            </form>

            {habits.map((h) => {
              const done = h.dates.includes(today);
              const streak = calcStreak(h.dates);
              return (
                <div key={h.id} className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => toggleHabitToday(h.id)}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      background: 'transparent',
                      border: 'none',
                      color: 'inherit',
                      textAlign: 'left',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    <span
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 7,
                        border: `2px solid ${done ? '#4ADE80' : 'var(--yaru-border)'}`,
                        background: done ? '#22C55E' : 'transparent',
                        display: 'grid',
                        placeItems: 'center',
                        color: '#fff',
                        fontSize: 13,
                        fontWeight: 700,
                      }}
                    >
                      {done ? '✓' : ''}
                    </span>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{h.emoji} {h.name}</div>
                      <div style={{ fontSize: 11.5, color: '#FBBF24', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Flame size={12} /> {streak} dia(s) seguido(s) • {h.dates.length} total
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '4px 6px' }}
                    onClick={() => setHabits((prev) => prev.filter((x) => x.id !== h.id))}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}

            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13 }}>Mapa de Consistência (Últimos 28 dias)</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5 }}>
                {last28Days.map((d) => {
                  const ratio = habits.length > 0 ? d.count / habits.length : 0;
                  const bg = ratio === 0
                    ? 'rgba(255,255,255,0.06)'
                    : ratio < 0.5
                      ? 'rgba(233,84,32,0.4)'
                      : ratio < 1
                        ? 'rgba(233,84,32,0.75)'
                        : '#22C55E';
                  return (
                    <div
                      key={d.iso}
                      title={`${d.iso}: ${d.count}/${habits.length}`}
                      style={{
                        height: 22,
                        borderRadius: 5,
                        background: bg,
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 9.5,
                        color: '#fff',
                      }}
                    >
                      {d.iso.slice(8)}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: 18 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className={`yaru-btn ${mode === 'focus' ? 'primary' : ''}`} onClick={() => resetPomodoro('focus')}>
                Foco ({focusMin}m)
              </button>
              <button type="button" className={`yaru-btn ${mode === 'break' ? 'primary' : ''}`} onClick={() => resetPomodoro('break')}>
                Pausa ({breakMin}m)
              </button>
            </div>
            <div className="mono" style={{ fontSize: 48, fontWeight: 700, letterSpacing: 2 }}>
              {mm}:{ss}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="yaru-btn primary" style={{ padding: '10px 22px' }} onClick={togglePomodoro}>
                {running ? <><Pause size={15} /> Pausar</> : <><Play size={15} /> Iniciar</>}
              </button>
              <button type="button" className="yaru-btn" onClick={() => resetPomodoro(mode)}>
                <RotateCcw size={15} /> Resetar
              </button>
            </div>
            <div style={{ display: 'flex', gap: 12, width: '100%', maxWidth: 280 }}>
              <label style={{ flex: 1, fontSize: 12 }}>
                Foco (min)
                <input
                  type="number"
                  min={5}
                  max={90}
                  className="yaru-input mono"
                  value={focusMin}
                  onChange={(e) => {
                    const v = Math.max(5, Math.min(90, Number(e.target.value) || 25));
                    setFocusMin(v);
                    if (!running && mode === 'focus') setSecondsLeft(v * 60);
                  }}
                />
              </label>
              <label style={{ flex: 1, fontSize: 12 }}>
                Pausa (min)
                <input
                  type="number"
                  min={1}
                  max={30}
                  className="yaru-input mono"
                  value={breakMin}
                  onChange={(e) => {
                    const v = Math.max(1, Math.min(30, Number(e.target.value) || 5));
                    setBreakMin(v);
                    if (!running && mode === 'break') setSecondsLeft(v * 60);
                  }}
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
