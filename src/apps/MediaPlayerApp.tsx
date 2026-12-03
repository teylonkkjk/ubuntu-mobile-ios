import {
  Film,
  Music,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, normalizePath, readFile, removeNode, writeFile } from '../os/vfs';

const MAX_MEDIA_BYTES = 15 * 1024 * 1024;
const MEDIA_EXT_RE = /\.(mp3|wav|m4a|ogg|aac|mp4|mov|webm)$/i;
const VIDEO_EXT_RE = /\.(mp4|mov|webm)$/i;

type EqPresetId = 'flat' | 'bass' | 'voice' | 'rock';

const EQ_PRESETS: Record<EqPresetId, { label: string; gains: [number, number, number] }> = {
  flat: { label: 'Flat', gains: [0, 0, 0] },
  bass: { label: 'Grave+', gains: [8, -1, 1] },
  voice: { label: 'Voz', gains: [-4, 7, 3] },
  rock: { label: 'Rock', gains: [5, -2, 6] },
};

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

interface AudioGraph {
  ctx: AudioContext;
  low: BiquadFilterNode;
  mid: BiquadFilterNode;
  high: BiquadFilterNode;
  analyser: AnalyserNode;
}

export function MediaPlayerApp({ initialPath }: { initialPath?: string }) {
  const { vfs, setVfs, setLiveActivity } = useUbuntu();
  const [selectedPath, setSelectedPath] = useState<string | null>(initialPath || null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('all');
  const [speedIdx, setSpeedIdx] = useState(1);
  const [eqPreset, setEqPreset] = useState<EqPresetId>('flat');
  const [isPlaying, setIsPlaying] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const graphMapRef = useRef<WeakMap<HTMLMediaElement, AudioGraph>>(new WeakMap());
  const activeGraphRef = useRef<AudioGraph | null>(null);

  useEffect(() => {
    if (initialPath) setSelectedPath(initialPath);
  }, [initialPath]);

  const tracks = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu')
      .filter((p) => MEDIA_EXT_RE.test(p))
      .map((p) => ({
        path: p,
        name: p.split('/').pop() || p,
        src: readFile(vfs, p) ?? '',
        isVideo: VIDEO_EXT_RE.test(p),
      }));
  }, [vfs]);

  const activeIndex = useMemo(() => {
    if (tracks.length === 0) return -1;
    if (selectedPath) {
      const idx = tracks.findIndex((t) => t.path === selectedPath);
      if (idx >= 0) return idx;
    }
    return 0;
  }, [tracks, selectedPath]);

  const activeTrack = activeIndex >= 0 ? tracks[activeIndex] : null;
  const playbackRate = SPEEDS[speedIdx] ?? 1;

  const applyEqToGraph = useCallback((graph: AudioGraph | null, preset: EqPresetId) => {
    if (!graph) return;
    const [gL, gM, gH] = EQ_PRESETS[preset].gains;
    graph.low.gain.value = gL;
    graph.mid.gain.value = gM;
    graph.high.gain.value = gH;
  }, []);

  const ensureAudioGraph = useCallback(
    (el: HTMLMediaElement | null) => {
      if (!el) return;
      try {
        let graph = graphMapRef.current.get(el);
        if (!graph) {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (!AudioCtx) return;
          const ctx = new AudioCtx();
          const src = ctx.createMediaElementSource(el);
          const low = ctx.createBiquadFilter();
          low.type = 'lowshelf';
          low.frequency.value = 120;
          const mid = ctx.createBiquadFilter();
          mid.type = 'peaking';
          mid.frequency.value = 1000;
          mid.Q.value = 1.0;
          const high = ctx.createBiquadFilter();
          high.type = 'highshelf';
          high.frequency.value = 6000;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;

          src.connect(low);
          low.connect(mid);
          mid.connect(high);
          high.connect(analyser);
          analyser.connect(ctx.destination);

          graph = { ctx, low, mid, high, analyser };
          graphMapRef.current.set(el, graph);
        }
        activeGraphRef.current = graph;
        applyEqToGraph(graph, eqPreset);
        if (graph.ctx.state === 'suspended') {
          void graph.ctx.resume();
        }
      } catch {
        // fallback silencioso se WebAudio não permitir neste stream
      }
    },
    [applyEqToGraph, eqPreset],
  );

  useEffect(() => {
    applyEqToGraph(activeGraphRef.current, eqPreset);
  }, [eqPreset, applyEqToGraph]);

  useEffect(() => {
    const el = activeTrack?.isVideo ? videoRef.current : audioRef.current;
    if (el) el.playbackRate = playbackRate;
  }, [playbackRate, activeTrack?.path, activeTrack?.isVideo]);

  useEffect(() => {
    if (!isPlaying || activeTrack?.isVideo) return;
    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      const graph = activeGraphRef.current;
      if (canvas) {
        const ctx2d = canvas.getContext('2d');
        if (ctx2d) {
          const w = canvas.width;
          const h = canvas.height;
          ctx2d.clearRect(0, 0, w, h);
          const grad = ctx2d.createLinearGradient(0, h, w, 0);
          grad.addColorStop(0, '#E95420');
          grad.addColorStop(0.5, '#F59E0B');
          grad.addColorStop(1, '#A855F7');
          ctx2d.fillStyle = grad;

          const count = 24;
          const barW = Math.max(4, Math.floor((w - (count - 1) * 3) / count));
          if (graph) {
            const bins = new Uint8Array(graph.analyser.frequencyBinCount);
            graph.analyser.getByteFrequencyData(bins);
            for (let i = 0; i < count; i++) {
              const val = bins[i % bins.length] / 255;
              const barH = Math.max(4, Math.round(val * (h - 6)));
              ctx2d.fillRect(i * (barW + 3), h - barH, barW, barH);
            }
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeTrack?.isVideo]);

  const jumpTrack = (delta: 1 | -1, autoPlay = true) => {
    if (tracks.length === 0) return;
    let nextIdx = activeIndex;
    if (shuffle && tracks.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * tracks.length);
      } while (nextIdx === activeIndex);
    } else {
      nextIdx = (activeIndex + delta + tracks.length) % tracks.length;
    }
    setSelectedPath(tracks[nextIdx].path);
    if (autoPlay) {
      window.setTimeout(() => {
        const el = tracks[nextIdx].isVideo ? videoRef.current : audioRef.current;
        void el?.play().catch(() => {});
      }, 60);
    }
  };

  const handleTrackEnded = () => {
    if (!activeTrack) return;
    const el = activeTrack.isVideo ? videoRef.current : audioRef.current;
    if (repeatMode === 'one' && el) {
      el.currentTime = 0;
      void el.play().catch(() => {});
      return;
    }
    if (repeatMode === 'all' || shuffle || activeIndex < tracks.length - 1) {
      jumpTrack(1, true);
    } else {
      setIsPlaying(false);
    }
  };

  const handleImport = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (file.size > MAX_MEDIA_BYTES) {
        setNotice(`${file.name}: acima de 15 MB.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const folder = VIDEO_EXT_RE.test(file.name) ? '/home/ubuntu/Vídeos' : '/home/ubuntu/Música';
        const dest = normalizePath(file.name, folder);
        setVfs((prev) => writeFile(mkdir(prev, folder, true), dest, dataUrl, false));
        setSelectedPath(dest);
        setNotice(`Mídia salva em ${dest}`);
      };
      reader.readAsDataURL(file);
    });
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*,video/*,.mp3,.wav,.m4a,.mp4,.mov,.webm"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          handleImport(e.target.files);
          e.target.value = '';
        }}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Music size={16} color="var(--yaru-accent)" /> Player Ubuntu Pro
        </strong>
        <button type="button" className="yaru-btn primary" onClick={() => fileRef.current?.click()}>
          <Upload size={14} /> Importar
        </button>
      </div>

      {notice && (
        <div style={{ fontSize: 12, color: '#93C5FD', background: '#1E293B', padding: '6px 10px', borderRadius: 8 }}>
          {notice}
        </div>
      )}

      {activeTrack ? (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              {activeTrack.isVideo ? <Film size={16} color="#F97316" /> : <Music size={16} color="#22C55E" />}
              <strong style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeTrack.name}
              </strong>
            </div>
            <button
              type="button"
              className="yaru-btn mono"
              style={{ padding: '3px 7px', fontSize: 11, flexShrink: 0 }}
              onClick={() => setSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            >
              {playbackRate}x
            </button>
          </div>

          {!activeTrack.isVideo && (
            <canvas
              ref={canvasRef}
              width={320}
              height={42}
              style={{ width: '100%', height: 42, borderRadius: 8, background: 'rgba(0,0,0,0.28)' }}
            />
          )}

          {activeTrack.isVideo ? (
            <video
              ref={videoRef}
              src={activeTrack.src}
              controls
              playsInline
              onPlay={() => {
                setIsPlaying(true);
                setLiveActivity({ kind: 'music', label: `▶ ${activeTrack.name}`, appId: 'media' });
              }}
              onPause={() => {
                setIsPlaying(false);
                setLiveActivity(null);
              }}
              onEnded={handleTrackEnded}
              style={{ width: '100%', maxHeight: 220, borderRadius: 8, background: '#000' }}
            />
          ) : (
            <audio
              ref={audioRef}
              src={activeTrack.src}
              controls
              onPlay={() => {
                setIsPlaying(true);
                ensureAudioGraph(audioRef.current);
                setLiveActivity({ kind: 'music', label: `🎵 ${activeTrack.name}`, appId: 'media' });
              }}
              onPause={() => {
                setIsPlaying(false);
                setLiveActivity(null);
              }}
              onEnded={handleTrackEnded}
              style={{ width: '100%' }}
            />
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 5 }}>
              <button type="button" className="yaru-btn" style={{ padding: '5px 8px' }} onClick={() => jumpTrack(-1)}>
                <SkipBack size={13} />
              </button>
              <button
                type="button"
                className="yaru-btn primary"
                style={{ padding: '5px 10px' }}
                onClick={() => {
                  const el = activeTrack.isVideo ? videoRef.current : audioRef.current;
                  if (!el) return;
                  if (el.paused) void el.play().catch(() => {});
                  else el.pause();
                }}
              >
                {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              </button>
              <button type="button" className="yaru-btn" style={{ padding: '5px 8px' }} onClick={() => jumpTrack(1)}>
                <SkipForward size={13} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 5 }}>
              <button
                type="button"
                className={`yaru-btn ${shuffle ? 'primary' : ''}`}
                style={{ padding: '5px 8px', fontSize: 11 }}
                onClick={() => setShuffle((s) => !s)}
                title="Aleatório"
              >
                <Shuffle size={12} />
              </button>
              <button
                type="button"
                className={`yaru-btn ${repeatMode !== 'off' ? 'primary' : ''}`}
                style={{ padding: '5px 8px', fontSize: 11 }}
                onClick={() =>
                  setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'))
                }
                title="Repetir"
              >
                <Repeat size={12} /> {repeatMode === 'one' ? '1' : repeatMode === 'all' ? '∞' : ''}
              </button>
            </div>
          </div>

          {!activeTrack.isVideo && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, overflowX: 'auto' }}>
              <span style={{ fontSize: 11, color: 'var(--yaru-text-dim)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <Sliders size={11} /> EQ:
              </span>
              {(Object.keys(EQ_PRESETS) as EqPresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  className={`yaru-btn ${eqPreset === id ? 'primary' : ''}`}
                  style={{ padding: '3px 7px', fontSize: 11, flexShrink: 0 }}
                  onClick={() => setEqPreset(id)}
                >
                  {EQ_PRESETS[id].label}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="yaru-card" style={{ textAlign: 'center', padding: 24, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>Nenhum arquivo .mp3 / .wav / .mp4 em /home/ubuntu</div>
          <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>
            Toque em "Importar" para reproduzir músicas ou vídeos com playlist e equalizador.
          </div>
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {tracks.map((tr) => {
          const active = activeTrack?.path === tr.path;
          return (
            <div
              key={tr.path}
              className="yaru-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                border: active ? '1px solid var(--yaru-accent)' : undefined,
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedPath(tr.path)}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--yaru-text)',
                  textAlign: 'left',
                  minWidth: 0,
                  cursor: 'pointer',
                }}
              >
                <Play size={14} color={active ? '#E95420' : '#9CA3AF'} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }}>
                  {tr.name}
                </span>
              </button>
              <button
                type="button"
                className="yaru-btn"
                style={{ padding: 5 }}
                onClick={() => {
                  try {
                    setVfs((prev) => removeNode(prev, tr.path, true));
                  } catch {}
                }}
              >
                <Trash2 size={12} color="#EF4444" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
