import { Camera, Image as ImageIcon, Mic, Square, Upload, Video } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { mkdir, writeFile } from '../os/vfs';

type Mode = 'camera' | 'audio';

function compressImageToDataUrl(file: File): Promise<string> {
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
  const { setVfs, updateSettings, openApp, showToast } = useUbuntu();
  const [mode, setMode] = useState<Mode>('camera');
  const [lastPhoto, setLastPhoto] = useState<{ path: string; src: string } | null>(null);
  const [liveOn, setLiveOn] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  // Gravador de áudio
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [lastAudioPath, setLastAudioPath] = useState<string | null>(null);

  const fileCaptureRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      recorderRef.current?.stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setRecSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  const savePhotoToVfs = (dataUrl: string) => {
    const fileName = `foto_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.jpg`;
    const dest = `/home/ubuntu/Imagens/${fileName}`;
    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Imagens', true), dest, dataUrl, false));
    setLastPhoto({ path: dest, src: dataUrl });
    setStatus(`Foto salva em ${dest}`);
    showToast(`Foto salva em Imagens/${fileName}`);
  };

  const handleNativeCapture = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      savePhotoToVfs(dataUrl);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const startLiveCamera = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('Preview ao vivo indisponível aqui; use o botão "Tirar Foto (iPhone)".');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setLiveOn(true);
      setStatus(null);
    } catch {
      setStatus('Permissão da câmera web recusada. Use "Tirar Foto (iPhone)" abaixo.');
    }
  };

  const stopLiveCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setLiveOn(false);
  };

  const snapLiveFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    savePhotoToVfs(canvas.toDataURL('image/jpeg', 0.88));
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
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const ext = (mr.mimeType || '').includes('mp4') ? 'm4a' : 'webm';
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const fileName = `gravacao_${Date.now().toString(36)}.${ext}`;
          const dest = `/home/ubuntu/Downloads/${fileName}`;
          setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Downloads', true), dest, dataUrl, false));
          setLastAudioPath(dest);
          setStatus(`Áudio salvo em ${dest}`);
          showToast(`Gravação salva em Downloads/${fileName}`);
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = mr;
      mr.start();
      setRecSec(0);
      setRecording(true);
      setStatus('Gravando áudio...');
    } catch {
      setStatus('Não foi possível acessar o microfone no aparelho.');
    }
  };

  const stopVoiceRecord = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <input
        ref={fileCaptureRef}
        type="file"
        accept="image/*"
        capture="environment"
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
          <Camera size={14} /> Câmera
        </button>
        <button
          type="button"
          className={`yaru-btn ${mode === 'audio' ? 'primary' : ''}`}
          style={{ flex: 1 }}
          onClick={() => setMode('audio')}
        >
          <Mic size={14} /> Gravador de Voz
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
              <button
                type="button"
                className="yaru-btn primary"
                style={{ padding: '12px 14px', justifyContent: 'center', fontSize: 14 }}
                onClick={() => fileCaptureRef.current?.click()}
              >
                <Camera size={18} /> Tirar Foto (Câmera Nativa iPhone)
              </button>

              {!liveOn ? (
                <button type="button" className="yaru-btn" onClick={() => void startLiveCamera()}>
                  <Video size={14} /> Ativar Preview ao Vivo (WebRTC)
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    style={{ width: '100%', borderRadius: 10, background: '#000', maxHeight: 260, objectFit: 'cover' }}
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="yaru-btn primary" style={{ flex: 1 }} onClick={snapLiveFrame}>
                      <Camera size={14} /> Capturar Frame
                    </button>
                    <button type="button" className="yaru-btn" onClick={stopLiveCamera}>
                      Parar Preview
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
                    <Upload size={13} /> Usar como Wallpaper
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ flex: 1, fontSize: 12 }}
                    onClick={() => openApp('gallery', lastPhoto.path)}
                  >
                    <ImageIcon size={13} /> Abrir na Galeria
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: 20 }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                background: recording ? 'rgba(239,68,68,0.22)' : 'rgba(255,255,255,0.08)',
                border: recording ? '2px solid #EF4444' : '1px solid var(--yaru-border)',
              }}
            >
              <Mic size={30} color={recording ? '#F87171' : '#E5E7EB'} />
            </div>

            <div className="tabular mono" style={{ fontSize: 28, fontWeight: 700 }}>
              {String(Math.floor(recSec / 60)).padStart(2, '0')}:{String(recSec % 60).padStart(2, '0')}
            </div>

            {!recording ? (
              <button type="button" className="yaru-btn primary" onClick={() => void startVoiceRecord()}>
                <Mic size={15} /> Iniciar Gravação
              </button>
            ) : (
              <button
                type="button"
                className="yaru-btn"
                style={{ background: '#DC2626', color: '#fff' }}
                onClick={stopVoiceRecord}
              >
                <Square size={15} /> Parar & Salvar
              </button>
            )}

            {lastAudioPath && (
              <button
                type="button"
                className="yaru-btn"
                onClick={() => openApp('media', lastAudioPath)}
              >
                Ouvir última gravação no Player
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
