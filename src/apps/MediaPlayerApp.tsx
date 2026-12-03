import { Film, Music, Play, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, normalizePath, readFile, removeNode, writeFile } from '../os/vfs';

const MAX_MEDIA_BYTES = 15 * 1024 * 1024;
const MEDIA_EXT_RE = /\.(mp3|wav|m4a|ogg|aac|mp4|mov|webm)$/i;
const VIDEO_EXT_RE = /\.(mp4|mov|webm)$/i;

export function MediaPlayerApp({ initialPath }: { initialPath?: string }) {
  const { vfs, setVfs } = useUbuntu();
  const [selectedPath, setSelectedPath] = useState<string | null>(initialPath || null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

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

  const activeTrack =
    (selectedPath ? tracks.find((t) => t.path === selectedPath) : null) ?? tracks[0] ?? null;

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
        const folder = VIDEO_EXT_RE.test(file.name) ? '/home/ubuntu/Downloads' : '/home/ubuntu/Downloads';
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
          <Music size={16} color="var(--yaru-accent)" /> Player Ubuntu (VLC Mobile)
        </strong>
        <button type="button" className="yaru-btn primary" onClick={() => fileRef.current?.click()}>
          <Upload size={14} /> Importar Áudio/Vídeo
        </button>
      </div>

      {notice && (
        <div style={{ fontSize: 12, color: '#93C5FD', background: '#1E293B', padding: '6px 10px', borderRadius: 8 }}>
          {notice}
        </div>
      )}

      {activeTrack ? (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {activeTrack.isVideo ? <Film size={16} color="#F97316" /> : <Music size={16} color="#22C55E" />}
            <strong style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeTrack.name}
            </strong>
          </div>
          {activeTrack.isVideo ? (
            <video
              key={activeTrack.path}
              src={activeTrack.src}
              controls
              playsInline
              style={{ width: '100%', maxHeight: 240, borderRadius: 8, background: '#000' }}
            />
          ) : (
            <audio key={activeTrack.path} src={activeTrack.src} controls style={{ width: '100%' }} />
          )}
        </div>
      ) : (
        <div className="yaru-card" style={{ textAlign: 'center', padding: 24, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>Nenhum arquivo .mp3 / .wav / .mp4 em /home/ubuntu</div>
          <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>
            Toque em "Importar Áudio/Vídeo" para reproduzir músicas ou vídeos do seu iPhone aqui dentro.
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
