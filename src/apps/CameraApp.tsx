import {
  Bot,
  Camera,
  FileText,
  Flag,
  Image as ImageIcon,
  Mic,
  QrCode,
  RefreshCw,
  Square,
  Timer,
  Upload,
  Video,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { openUrlNative } from '../os/nativeBrowser';
import { useUbuntu } from '../os/useUbuntuStore';
import { mkdir, writeFile } from '../os/vfs';

type Mode = 'camera' | 'audio';

function applyScannerContrast(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = lum > 132 ? Math.min(255, lum * 1.2) : Math.max(0, lum * 0.55);
    d[i] = boosted;
    d[i + 1] = boosted;
    d[i + 2] = boosted;
  }
  ctx.putImageData(img, 0, 0);
}

function compressImageToDataUrl(file: File, scanMode: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        if (scanMode) applyScannerContrast(canvas, ctx);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Falha ao ler foto'));
    reader.readAsDataURL(file);
  });
}

export function CameraApp() {
  const { setVfs, updateSettings, openApp, showToast, setLiveActivity, copyToClipboard } = useUbuntu();
  const [mode, setMode] = useState<Mode>('camera');
  const [lastPhoto, setLastPhoto] = useState<{ path: string; src: string } | null>(null);
  const [liveOn, setLiveOn] = useState(false);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [timerSec, setTimerSec] = useState<0 | 3 | 10>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [scannerMode, setScannerMode] = useState(false);
  const [qrFound, setQrFound] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // Gravador de voz Pro
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [transcript, setTranscript] = useState('');
  const [lastAudioPath, setLastAudioPath] = useState<string | null>(null);

  const fileCaptureRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<{ stop?: () => void } | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      recorderRef.current?.stream?.getTracks().forEach((t) => t.stop());
      try { speechRecRef.current?.stop?.(); } catch {}
    };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      setRecSec((s) => {
        const next = s + 1;
        const mm = String(Math.floor(next / 60)).padStart(2, '0');
        const ss = String(next % 60).padStart(2, '0');
        setLiveActivity({ kind: 'recording', label: `REC ${mm}:${ss}`, appId: 'camera' });
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording, setLiveActivity]);

  const savePhotoToVfs = (dataUrl: string, asScan = scannerMode) => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dir = asScan ? '/home/ubuntu/Documentos' : '/home/ubuntu/Imagens';
    const fileName = `${asScan ? 'scan' : 'foto'}_${stamp}.jpg`;
    const dest = `${dir}/${fileName}`;
    setVfs((prev) => writeFile(mkdir(prev, dir, true), dest, dataUrl, false));
    setLastPhoto({ path: dest, src: dataUrl });
    setStatus(`${asScan ? 'Documento escaneado' : 'Foto salva'} em ${dest}`);
    showToast(`Salvo em ${dest}`);
  };

  const handleNativeCapture = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, scannerMode);
      savePhotoToVfs(dataUrl, scannerMode);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const startLiveCamera = async (dir: 'environment' | 'user' = facing) => {
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('Preview ao vivo indisponível aqui; use o botão "Tirar Foto".');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: dir } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setLiveOn(true);
      setStatus(null);
    } catch {
      setStatus('Permissão da câmera web recusada. Use "Tirar Foto" abaixo.');
    }
  };

  const stopLiveCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLiveOn(false);
  };

  const snapNow = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    if (scannerMode) applyScannerContrast(canvas, ctx);
    savePhotoToVfs(canvas.toDataURL('image/jpeg', 0.88), scannerMode);
  };

  const snapLiveFrame = () => {
    if (timerSec === 0) {
      snapNow();
      return;
    }
    let left: number = timerSec;
    setCountdown(left);
    const id = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        window.clearInterval(id);
        setCountdown(null);
        snapNow();
      } else {
        setCountdown(left);
      }
    }, 1000);
  };

  const scanQrFromVideo = async () => {
    const video = videoRef.current;
    if (!video) return;
    const Detector = (window as unknown as {
      BarcodeDetector?: new (opts: { formats: string[] }) => {
        detect: (src: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
      };
    }).BarcodeDetector;
    if (!Detector) {
      setStatus('Leitor QR em tempo real requer suporte BarcodeDetector; use o app QR & Conv.');
      return;
    }
    try {
      const detector = new Detector({ formats: ['qr_code'] });
      const codes = await detector.detect(video);
      const val = codes[0]?.rawValue;
      if (val) {
        setQrFound(val);
        showToast(`QR detectado: ${val}`);
      } else {
        setStatus('Nenhum QR Code visível neste frame. Aproxime a câmera e tente de novo.');
      }
    } catch {
      setStatus('Falha ao ler QR neste navegador.');
    }
  };

  const startVoiceRecord = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        setStatus('Gravador de áudio não suportado neste WebView.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      setBookmarks([]);
      setTranscript('');
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        try { speechRecRef.current?.stop?.(); } catch {}
        setLiveActivity(null);
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const ext = (mr.mimeType || '').includes('mp4') ? 'm4a' : 'webm';
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const fileName = `gravacao_${Date.now().toString(36)}.${ext}`;
          const dest = `/home/ubuntu/Música/${fileName}`;
          setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Música', true), dest, dataUrl, false));
          setLastAudioPath(dest);
          setStatus(`Áudio salvo em ${dest}`);
          showToast(`Gravação salva em Música/${fileName}`);
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = mr;
      mr.start();
      setRecSec(0);
      setRecording(true);
      setLiveActivity({ kind: 'recording', label: 'REC 00:00', appId: 'camera' });
      setStatus('Gravando áudio...');

      // Transcrição ao vivo se suportado
      try {
        const SR = (window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
            start: () => void;
            stop: () => void;
          };
        }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: never }).webkitSpeechRecognition;
        if (SR) {
          const rec = new SR();
          rec.lang = 'pt-BR';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            const parts: string[] = [];
            for (let i = 0; i < ev.results.length; i++) {
              parts.push(ev.results[i][0].transcript);
            }
            setTranscript(parts.join(' ').trim());
          };
          rec.start();
          speechRecRef.current = rec;
        }
      } catch {}
    } catch {
      setStatus('Não foi possível acessar o microfone no aparelho.');
    }
  };

  const stopVoiceRecord = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    try { speechRecRef.current?.stop?.(); } catch {}
    setRecording(false);
    setLiveActivity(null);
  };

  const fmtTime = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <input
        ref={fileCaptureRef}
        type="file"
        accept="image/*"
        capture={facing}
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleNativeCapture(e.target.files);
          e.target.value = '';
        }}
      />

      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          className={`yaru-btn ${mode === 'camera' ? 'primary' : ''}`}
          style={{ flex: 1 }}
          onClick={() => setMode('camera')}
        >
          <Camera size={14} /> Câmera & Scanner
        </button>
        <button
          type="button"
          className={`yaru-btn ${mode === 'audio' ? 'primary' : ''}`}
          style={{ flex: 1 }}
          onClick={() => setMode('audio')}
        >
          <Mic size={14} /> Voz Pro
        </button>
      </div>

      {status && (
        <div className="yaru-card" style={{ fontSize: 12, color: '#93C5FD', borderColor: '#3B82F6' }}>
          {status}
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {mode === 'camera' ? (
          <>
            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`yaru-btn ${scannerMode ? 'primary' : ''}`}
                  style={{ flex: 1, fontSize: 11.5 }}
                  onClick={() => setScannerMode((v) => !v)}
                >
                  <FileText size={13} /> {scannerMode ? 'Scanner Doc ON' : 'Modo Scanner'}
                </button>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ fontSize: 11.5 }}
                  onClick={() => {
                    const next = facing === 'environment' ? 'user' : 'environment';
                    setFacing(next);
                    if (liveOn) void startLiveCamera(next);
                  }}
                >
                  <RefreshCw size={13} /> {facing === 'environment' ? 'Traseira' : 'Frontal'}
                </button>
                <button
                  type="button"
                  className={`yaru-btn ${timerSec > 0 ? 'primary' : ''}`}
                  style={{ fontSize: 11.5 }}
                  onClick={() => setTimerSec((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))}
                >
                  <Timer size={13} /> {timerSec === 0 ? 'Sem Timer' : `${timerSec}s`}
                </button>
              </div>

              <button
                type="button"
                className="yaru-btn primary"
                style={{ padding: '12px 14px', justifyContent: 'center', fontSize: 14 }}
                onClick={() => fileCaptureRef.current?.click()}
              >
                <Camera size={18} /> {scannerMode ? 'Escanear Documento' : 'Tirar Foto (Câmera)'}
              </button>

              {!liveOn ? (
                <button type="button" className="yaru-btn" onClick={() => void startLiveCamera(facing)}>
                  <Video size={14} /> Ativar Preview ao Vivo (QR & Timer)
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, position: 'relative' }}>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    style={{
                      width: '100%',
                      borderRadius: 10,
                      background: '#000',
                      maxHeight: 260,
                      objectFit: 'cover',
                      filter: scannerMode ? 'grayscale(1) contrast(1.4)' : undefined,
                    }}
                  />
                  {countdown !== null && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 56,
                        fontWeight: 900,
                        color: '#fff',
                        textShadow: '0 4px 16px #000',
                        pointerEvents: 'none',
                      }}
                    >
                      {countdown}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="yaru-btn primary" style={{ flex: 1 }} onClick={snapLiveFrame}>
                      <Camera size={14} /> {scannerMode ? 'Capturar Scan' : 'Capturar'}
                    </button>
                    <button type="button" className="yaru-btn" onClick={() => void scanQrFromVideo()}>
                      <QrCode size={14} /> Ler QR
                    </button>
                    <button type="button" className="yaru-btn" onClick={stopLiveCamera}>
                      Parar
                    </button>
                  </div>
                </div>
              )}

              {qrFound && (
                <div className="yaru-card" style={{ borderColor: '#22C55E', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: 12 }}>QR Code lido:</strong>
                  <div className="mono" style={{ fontSize: 11.5, wordBreak: 'break-all' }}>{qrFound}</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {/^https?:\/\//i.test(qrFound) && (
                      <button type="button" className="yaru-btn primary" style={{ flex: 1, fontSize: 11.5 }} onClick={() => void openUrlNative(qrFound)}>
                        Abrir no Navegador Pro
                      </button>
                    )}
                    <button type="button" className="yaru-btn" style={{ flex: 1, fontSize: 11.5 }} onClick={() => copyToClipboard(qrFound)}>
                      Copiar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {lastPhoto && (
              <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong style={{ fontSize: 12.5 }}>Última Captura ({lastPhoto.path})</strong>
                <img
                  src={lastPhoto.src}
                  alt="Captura Ubuntu"
                  style={{ width: '100%', maxHeight: 240, objectFit: 'contain', borderRadius: 10, background: '#000' }}
                />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="yaru-btn primary"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={() => {
                      updateSettings({ customWallpaperSrc: lastPhoto.src });
                      showToast('Wallpaper do Ubuntu atualizado!');
                    }}
                  >
                    <Upload size={13} /> Wallpaper
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={() => openApp('gallery', lastPhoto.path)}
                  >
                    <ImageIcon size={13} /> Galeria
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 16 }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                background: recording ? 'rgba(239,68,68,0.22)' : 'rgba(255,255,255,0.08)',
                border: recording ? '2px solid #EF4444' : '1px solid var(--yaru-border)',
              }}
            >
              <Mic size={28} color={recording ? '#F87171' : '#E5E7EB'} />
            </div>

            <div className="tabular mono" style={{ fontSize: 28, fontWeight: 700 }}>
              {fmtTime(recSec)}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {!recording ? (
                <button type="button" className="yaru-btn primary" onClick={() => void startVoiceRecord()}>
                  <Mic size={15} /> Iniciar Gravação
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="yaru-btn"
                    onClick={() => setBookmarks((b) => [...b, fmtTime(recSec)])}
                  >
                    <Flag size={14} color="#FBBF24" /> Marcador
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ background: '#DC2626', color: '#fff' }}
                    onClick={stopVoiceRecord}
                  >
                    <Square size={15} /> Parar
                  </button>
                </>
              )}
            </div>

            {bookmarks.length > 0 && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'center' }}>
                {bookmarks.map((bm, idx) => (
                  <span key={`${bm}_${idx}`} className="mono" style={{ fontSize: 11, padding: '2px 7px', borderRadius: 999, background: 'rgba(251,191,36,0.2)', color: '#FDE68A' }}>
                    ⚑ {bm}
                  </span>
                ))}
              </div>
            )}

            {transcript && (
              <div style={{ width: '100%', padding: 8, borderRadius: 8, background: 'rgba(0,0,0,0.25)', fontSize: 12, lineHeight: 1.45 }}>
                <strong>Transcrição ao vivo:</strong>
                <div style={{ marginTop: 4 }}>{transcript}</div>
                <button
                  type="button"
                  className="yaru-btn primary"
                  style={{ marginTop: 8, fontSize: 11.5, width: '100%' }}
                  onClick={() => openApp('ai', `Resuma em tópicos esta gravação:\n\n${transcript}`)}
                >
                  <Bot size={13} /> Resumir na IA Ubuntu
                </button>
              </div>
            )}

            {lastAudioPath && (
              <button type="button" className="yaru-btn" onClick={() => openApp('media', lastAudioPath)}>
                Ouvir última gravação no Player
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
