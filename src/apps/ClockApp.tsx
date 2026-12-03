import { AlarmClock, Flag, Globe, Hourglass, Play, Plus, RotateCcw, Square, Timer, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cancelNativeNotification, scheduleNativeNotification } from '../os/nativeSystem';
import { useUbuntu } from '../os/useUbuntuStore';

type ClockTab = 'world' | 'stopwatch' | 'timer' | 'alarms';

interface AlarmItem {
  id: string;
  time: string;
  label: string;
  enabled: boolean;
}

const ALARMS_KEY = 'ubuntu_alarms_v1';

const WORLD_CITIES = [
  { city: 'Brasília / São Paulo', tz: 'America/Sao_Paulo' },
  { city: 'Nova York', tz: 'America/New_York' },
  { city: 'Londres', tz: 'Europe/London' },
  { city: 'Berlim', tz: 'Europe/Berlin' },
  { city: 'Tóquio', tz: 'Asia/Tokyo' },
  { city: 'UTC Global', tz: 'UTC' },
];

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // sem suporte a WebAudio
  }
}

function fmtStopwatch(ms: number): string {
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function ClockApp() {
  const { showToast, setLiveActivity } = useUbuntu();
  const [tab, setTab] = useState<ClockTab>('world');
  const [now, setNow] = useState(() => new Date());

  // Cronômetro
  const [swRunning, setSwRunning] = useState(false);
  const [swElapsed, setSwElapsed] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const swStartRef = useRef<number>(0);
  const swElapsedRef = useRef<number>(0);
  swElapsedRef.current = swElapsed;

  // Timer
  const [timerInputMin, setTimerInputMin] = useState(5);
  const [timerTotalSec, setTimerTotalSec] = useState(300);
  const [timerLeftSec, setTimerLeftSec] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  // Alarmes
  const [alarms, setAlarms] = useState<AlarmItem[]>(() => {
    try {
      const raw = localStorage.getItem(ALARMS_KEY);
      if (raw) return JSON.parse(raw) as AlarmItem[];
    } catch {}
    return [{ id: 'al_1', time: '07:00', label: 'Acordar (Ubuntu)', enabled: false }];
  });
  const [newAlarmTime, setNewAlarmTime] = useState('08:00');
  const [newAlarmLabel, setNewAlarmLabel] = useState('Lembrete');
  const lastFiredRef = useRef<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(ALARMS_KEY, JSON.stringify(alarms));
    } catch {}
  }, [alarms]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setNow(d);
      const hhmm = d.toTimeString().slice(0, 5);
      const stamp = `${d.toDateString()}_${hhmm}`;
      if (lastFiredRef.current !== stamp) {
        const hit = alarms.find((a) => a.enabled && a.time === hhmm);
        if (hit && d.getSeconds() < 2) {
          lastFiredRef.current = stamp;
          playBeep();
          showToast(`Alarme ${hit.time}: ${hit.label}`);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [alarms, showToast]);

  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = performance.now() - swElapsedRef.current;
    const id = window.setInterval(() => {
      setSwElapsed(performance.now() - swStartRef.current);
    }, 33);
    return () => window.clearInterval(id);
  }, [swRunning]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerLeftSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setLiveActivity(null);
          playBeep();
          showToast('Timer concluído!');
          return 0;
        }
        const nxt = prev - 1;
        setLiveActivity({
          kind: 'timer',
          label: `⏱ ${String(Math.floor(nxt / 60)).padStart(2, '0')}:${String(nxt % 60).padStart(2, '0')}`,
          appId: 'clock',
        });
        return nxt;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, showToast, setLiveActivity]);

  const setPresetTimer = (mins: number) => {
    setTimerRunning(false);
    setLiveActivity(null);
    setTimerInputMin(mins);
    setTimerTotalSec(mins * 60);
    setTimerLeftSec(mins * 60);
    void cancelNativeNotification('ubuntu_timer');
  };

  const toggleTimer = () => {
    setTimerRunning((running) => {
      const next = !running;
      if (next) {
        setLiveActivity({
          kind: 'timer',
          label: `⏱ ${String(Math.floor(timerLeftSec / 60)).padStart(2, '0')}:${String(timerLeftSec % 60).padStart(2, '0')}`,
          appId: 'clock',
        });
        void scheduleNativeNotification({
          id: 'ubuntu_timer',
          title: 'Timer Ubuntu Concluído',
          body: 'Seu temporizador terminou!',
          delaySeconds: Math.max(1, timerLeftSec),
        });
      } else {
        setLiveActivity(null);
        void cancelNativeNotification('ubuntu_timer');
      }
      return next;
    });
  };

  const syncAlarmNotification = (alarm: AlarmItem) => {
    const notifId = `ubuntu_alarm_${alarm.id}`;
    if (!alarm.enabled) {
      void cancelNativeNotification(notifId);
      return;
    }
    const [hh, mm] = alarm.time.split(':').map((n) => parseInt(n, 10));
    if (Number.isFinite(hh) && Number.isFinite(mm)) {
      void scheduleNativeNotification({
        id: notifId,
        title: `Alarme ${alarm.time}`,
        body: alarm.label,
        hour: hh,
        minute: mm,
        repeats: true,
      });
    }
  };

  const addAlarm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlarmTime) return;
    const item: AlarmItem = {
      id: `al_${Date.now().toString(36)}`,
      time: newAlarmTime,
      label: newAlarmLabel.trim() || 'Alarme',
      enabled: true,
    };
    setAlarms((prev) => [...prev, item]);
    syncAlarmNotification(item);
    showToast(`Alarme configurado para ${newAlarmTime}`);
  };

  const pctTimer = timerTotalSec > 0 ? Math.round((timerLeftSec / timerTotalSec) * 100) : 0;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'world' as const, label: 'Mundial', icon: Globe },
          { id: 'stopwatch' as const, label: 'Cronômetro', icon: Timer },
          { id: 'timer' as const, label: 'Timer', icon: Hourglass },
          { id: 'alarms' as const, label: 'Alarmes', icon: AlarmClock },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`yaru-btn ${tab === t.id ? 'primary' : ''}`}
            style={{ padding: '6px 10px', fontSize: 12, flexShrink: 0 }}
            onClick={() => setTab(t.id)}
          >
            <t.icon size={13} /> {t.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {tab === 'world' && (
          <>
            <div className="yaru-card" style={{ textAlign: 'center', padding: '16px 12px' }}>
              <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>Hora Local do Sistema</div>
              <div className="tabular mono" style={{ fontSize: 38, fontWeight: 800, marginTop: 4 }}>
                {now.toLocaleTimeString('pt-BR')}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--yaru-text-dim)', marginTop: 4, textTransform: 'capitalize' }}>
                {now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </div>
            </div>

            {WORLD_CITIES.map((c) => {
              const t = now.toLocaleTimeString('pt-BR', { timeZone: c.tz, hour: '2-digit', minute: '2-digit' });
              const d = now.toLocaleDateString('pt-BR', { timeZone: c.tz, day: '2-digit', month: 'short' });
              return (
                <div
                  key={c.tz}
                  className="yaru-card"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <div>
                    <strong style={{ fontSize: 13.5 }}>{c.city}</strong>
                    <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>{c.tz} • {d}</div>
                  </div>
                  <span className="tabular mono" style={{ fontSize: 22, fontWeight: 700 }}>{t}</span>
                </div>
              );
            })}
          </>
        )}

        {tab === 'stopwatch' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: 18 }}>
            <div className="tabular mono" style={{ fontSize: 40, fontWeight: 800 }}>
              {fmtStopwatch(swElapsed)}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="yaru-btn primary"
                onClick={() => setSwRunning((r) => !r)}
              >
                {swRunning ? <Square size={14} /> : <Play size={14} />}
                {swRunning ? 'Pausar' : 'Iniciar'}
              </button>
              <button
                type="button"
                className="yaru-btn"
                disabled={!swRunning}
                onClick={() => setLaps((prev) => [swElapsed, ...prev])}
              >
                <Flag size={14} /> Volta
              </button>
              <button
                type="button"
                className="yaru-btn"
                onClick={() => {
                  setSwRunning(false);
                  setSwElapsed(0);
                  setLaps([]);
                }}
              >
                <RotateCcw size={14} /> Zerar
              </button>
            </div>

            {laps.length > 0 && (
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 5, marginTop: 4 }}>
                {laps.map((lap, idx) => (
                  <div
                    key={`${lap}_${idx}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12.5,
                      padding: '5px 8px',
                      borderRadius: 8,
                      background: 'var(--yaru-surface-elevated)',
                    }}
                  >
                    <span>Volta #{laps.length - idx}</span>
                    <span className="mono tabular">{fmtStopwatch(lap)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'timer' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16 }}>
            <div className="tabular mono" style={{ fontSize: 42, fontWeight: 800, textAlign: 'center' }}>
              {String(Math.floor(timerLeftSec / 60)).padStart(2, '0')}:
              {String(timerLeftSec % 60).padStart(2, '0')}
            </div>

            <div style={{ height: 8, borderRadius: 999, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
              <div style={{ width: `${pctTimer}%`, height: '100%', background: 'var(--yaru-accent)', transition: 'width 0.3s' }} />
            </div>

            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
              {[1, 5, 10, 25].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`yaru-btn ${timerInputMin === m ? 'primary' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => setPresetTimer(m)}
                >
                  {m} min
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              <button
                type="button"
                className="yaru-btn primary"
                onClick={toggleTimer}
              >
                {timerRunning ? <Square size={14} /> : <Play size={14} />}
                {timerRunning ? 'Pausar' : 'Iniciar'}
              </button>
              <button
                type="button"
                className="yaru-btn"
                onClick={() => setPresetTimer(timerInputMin)}
              >
                <RotateCcw size={14} /> Reiniciar
              </button>
            </div>
          </div>
        )}

        {tab === 'alarms' && (
          <>
            <form onSubmit={addAlarm} className="yaru-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                type="time"
                className="yaru-input"
                style={{ width: 125, fontSize: 16 }}
                value={newAlarmTime}
                onChange={(e) => setNewAlarmTime(e.target.value)}
              />
              <input
                className="yaru-input"
                style={{ flex: 1, minWidth: 120, fontSize: 16 }}
                placeholder="Rótulo do alarme"
                value={newAlarmLabel}
                onChange={(e) => setNewAlarmLabel(e.target.value)}
              />
              <button type="submit" className="yaru-btn primary">
                <Plus size={14} /> Criar
              </button>
            </form>

            {alarms.map((a) => (
              <div
                key={a.id}
                className="yaru-card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
              >
                <div>
                  <div className="mono tabular" style={{ fontSize: 22, fontWeight: 700 }}>{a.time}</div>
                  <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>{a.label}</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`yaru-btn ${a.enabled ? 'primary' : ''}`}
                    style={{ padding: '6px 10px', fontSize: 12 }}
                    onClick={() => {
                      const updated = { ...a, enabled: !a.enabled };
                      syncAlarmNotification(updated);
                      setAlarms((prev) => prev.map((x) => (x.id === a.id ? updated : x)));
                    }}
                  >
                    {a.enabled ? 'Ativo' : 'Off'}
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '6px 9px' }}
                    onClick={() => {
                      void cancelNativeNotification(`ubuntu_alarm_${a.id}`);
                      setAlarms((prev) => prev.filter((x) => x.id !== a.id));
                    }}
                  >
                    <Trash2 size={14} color="#F87171" />
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
