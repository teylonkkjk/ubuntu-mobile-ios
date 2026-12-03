import {
  Check,
  Download,
  FileText,
  Image as ImageIcon,
  Maximize2,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, normalizePath, readFile, removeNode, writeFile } from '../os/vfs';
import { exportFileToIphone } from './FilesApp';

const MAX_MEDIA_BYTES = 2 * 1024 * 1024;

export function GalleryApp({ initialPath }: { initialPath?: string }) {
  const { vfs, setVfs, settings, updateSettings } = useUbuntu();
  const [tab, setTab] = useState<'media' | 'wallpapers'>('media');
  const [selectedPath, setSelectedPath] = useState<string | null>(initialPath || null);
  const [selectedWallpaperId, setSelectedWallpaperId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<1 | 1.5 | 2>(1);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [rotDeg, setRotDeg] = useState(0);
  const [brightnessPct, setBrightnessPct] = useState(100);
  const [filterKind, setFilterKind] = useState<'none' | 'grayscale(100%)' | 'sepia(85%)' | 'contrast(135%)' | 'invert(90%)'>('none');
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialPath) {
      setSelectedPath(initialPath);
      setTab('media');
      setZoom(1);
      setEditing(false);
      setRotDeg(0);
      setBrightnessPct(100);
      setFilterKind('none');
    }
  }, [initialPath]);

  const mediaFiles = useMemo(() => {
    const all = findNodes(vfs, '/home/ubuntu');
    return all
      .filter((p) => /\.(png|jpe?g|webp|gif|svg|pdf)$/i.test(p))
      .map((p) => {
        const content = readFile(vfs, p) ?? '';
        const isPdf = p.toLowerCase().endsWith('.pdf');
        return {
          path: p,
          name: p.split('/').pop() || p,
          content,
          isPdf,
        };
      });
  }, [vfs]);

  const handleImportMedia = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      if (file.size > MAX_MEDIA_BYTES) {
        setStatusMsg(`${file.name}: arquivo acima de 2 MB.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const dest = normalizePath(file.name, '/home/ubuntu/Imagens');
        setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Imagens', true), dest, dataUrl, false));
        setSelectedPath(dest);
        setTab('media');
        setStatusMsg(`Adicionado em ${dest}`);
      };
      reader.readAsDataURL(file);
    });
  };

  const activeMedia = selectedPath ? mediaFiles.find((m) => m.path === selectedPath) ?? null : null;
  const activeWallpaper = selectedWallpaperId
    ? ISO_WALLPAPER_LOOKUP(settings.wallpaperId, selectedWallpaperId)
    : null;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <input
        ref={importRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          handleImportMedia(e.target.files);
          e.target.value = '';
        }}
      />

      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button
          type="button"
          className={`yaru-btn ${tab === 'media' ? 'primary' : ''}`}
          style={{ flex: 1, fontSize: 12 }}
          onClick={() => {
            setTab('media');
            setSelectedWallpaperId(null);
          }}
        >
          <ImageIcon size={14} /> Minhas Mídias ({mediaFiles.length})
        </button>
        <button
          type="button"
          className={`yaru-btn ${tab === 'wallpapers' ? 'primary' : ''}`}
          style={{ flex: 1, fontSize: 12 }}
          onClick={() => {
            setTab('wallpapers');
            setSelectedPath(null);
          }}
        >
          <Maximize2 size={14} /> Wallpapers ISO
        </button>
        <button
          type="button"
          className="yaru-btn"
          style={{ fontSize: 12 }}
          onClick={() => importRef.current?.click()}
          title="Importar foto ou PDF do iPhone"
        >
          <Upload size={14} /> Importar
        </button>
      </div>

      {statusMsg && (
        <div style={{ fontSize: 12, color: '#93C5FD', background: '#1E293B', padding: '6px 10px', borderRadius: 8 }}>
          {statusMsg}
        </div>
      )}

      {/* Visualizador em Tela Cheia de Mídia/PDF */}
      {activeMedia && (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13 }}>{activeMedia.name}</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              {!activeMedia.isPdf && (
                <>
                  <button
                    type="button"
                    className={`yaru-btn ${editing ? 'primary' : ''}`}
                    style={{ padding: '4px 8px', fontSize: 11.5 }}
                    onClick={() => setEditing((v) => !v)}
                  >
                    <SlidersHorizontal size={13} /> Editar
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '4px 8px', fontSize: 11.5 }}
                    onClick={() => setZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}
                  >
                    <ZoomIn size={13} /> {Math.round(zoom * 100)}%
                  </button>
                </>
              )}
              <button
                type="button"
                className="yaru-btn"
                style={{ padding: '4px 8px', fontSize: 11.5 }}
                onClick={() => void exportFileToIphone(activeMedia.name, activeMedia.content)}
              >
                <Download size={13} />
              </button>
              <button
                type="button"
                className="yaru-btn"
                style={{ padding: '4px 8px' }}
                onClick={() => setSelectedPath(null)}
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {activeMedia.isPdf ? (
            <iframe
              title={activeMedia.name}
              src={activeMedia.content}
              style={{ width: '100%', height: 320, border: 'none', borderRadius: 8, background: '#fff' }}
            />
          ) : (
            <div style={{ overflow: 'auto', maxHeight: 320, borderRadius: 8, background: '#09090B', textAlign: 'center' }}>
              <img
                src={activeMedia.content}
                alt={activeMedia.name}
                style={{
                  width: `${zoom * 100}%`,
                  maxHeight: zoom === 1 ? 300 : undefined,
                  objectFit: 'contain',
                  display: 'block',
                  margin: '0 auto',
                  transform: `rotate(${rotDeg}deg)`,
                  filter: `${filterKind === 'none' ? '' : `${filterKind} `}brightness(${brightnessPct}%)`.trim(),
                }}
              />
            </div>
          )}

          {!activeMedia.isPdf && editing && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 6, borderTop: '1px solid var(--yaru-border)' }}>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
                <button type="button" className="yaru-btn" style={{ fontSize: 11.5, flexShrink: 0 }} onClick={() => setRotDeg((r) => (r + 90) % 360)}>
                  <RotateCw size={12} /> Girar 90° ({rotDeg}°)
                </button>
                {[
                  { id: 'none' as const, label: 'Normal' },
                  { id: 'grayscale(100%)' as const, label: 'P&B' },
                  { id: 'sepia(85%)' as const, label: 'Sépia' },
                  { id: 'contrast(135%)' as const, label: 'Contraste' },
                  { id: 'invert(90%)' as const, label: 'Invertido' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`yaru-btn ${filterKind === f.id ? 'primary' : ''}`}
                    style={{ fontSize: 11.5, flexShrink: 0 }}
                    onClick={() => setFilterKind(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span>Brilho</span>
                  <span>{brightnessPct}%</span>
                </div>
                <input type="range" min={50} max={160} value={brightnessPct} onChange={(e) => setBrightnessPct(Number(e.target.value))} style={{ width: '100%' }} />
              </div>
              <button
                type="button"
                className="yaru-btn primary"
                onClick={() => {
                  const img = new Image();
                  img.onload = () => {
                    const swap = rotDeg === 90 || rotDeg === 270;
                    const cw = swap ? img.height : img.width;
                    const ch = swap ? img.width : img.height;
                    const canvas = document.createElement('canvas');
                    canvas.width = cw;
                    canvas.height = ch;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return;
                    try {
                      ctx.filter = `${filterKind === 'none' ? '' : `${filterKind} `}brightness(${brightnessPct}%)`.trim();
                    } catch {}
                    ctx.translate(cw / 2, ch / 2);
                    ctx.rotate((rotDeg * Math.PI) / 180);
                    ctx.drawImage(img, -img.width / 2, -img.height / 2);
                    const out = canvas.toDataURL('image/jpeg', 0.9);
                    const base = activeMedia.name.replace(/\.[^.]+$/, '');
                    const dest = `/home/ubuntu/Imagens/${base}_edit_${Date.now().toString(36)}.jpg`;
                    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Imagens', true), dest, out, false));
                    setSelectedPath(dest);
                    setEditing(false);
                    setStatusMsg(`Foto editada salva em ${dest}`);
                  };
                  img.src = activeMedia.content;
                }}
              >
                <Check size={14} /> Salvar Cópia Editada
              </button>
            </div>
          )}

          {!activeMedia.isPdf && (
            <button
              type="button"
              className="yaru-btn primary"
              onClick={() => {
                updateSettings({ customWallpaperSrc: activeMedia.content });
                setStatusMsg(`Papel de parede atualizado com ${activeMedia.name}!`);
              }}
            >
              <Check size={14} /> Definir como Papel de Parede
            </button>
          )}
        </div>
      )}

      {/* Visualizador de Wallpaper da ISO */}
      {activeWallpaper && (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13 }}>{activeWallpaper.name}</strong>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 8px' }}
              onClick={() => setSelectedWallpaperId(null)}
            >
              <X size={13} />
            </button>
          </div>
          <img
            src={activeWallpaper.src}
            alt={activeWallpaper.name}
            style={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 8 }}
          />
          <button
            type="button"
            className="yaru-btn primary"
            onClick={() => updateSettings({ wallpaperId: activeWallpaper.id, customWallpaperSrc: null })}
          >
            <Check size={14} />
            {settings.wallpaperId === activeWallpaper.id
              ? 'Papel de Parede Atual'
              : 'Definir como Papel de Parede'}
          </button>
        </div>
      )}

      {/* Lista / Grade */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {tab === 'media' ? (
          mediaFiles.length === 0 ? (
            <div className="yaru-card" style={{ textAlign: 'center', padding: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Nenhuma foto ou PDF importado em /home/ubuntu</div>
              <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>
                Toque em "Importar" para trazer fotos, capturas de tela ou PDFs do iPhone para o Ubuntu.
              </div>
              <button type="button" className="yaru-btn primary" style={{ alignSelf: 'center' }} onClick={() => importRef.current?.click()}>
                <Upload size={14} /> Importar Foto / PDF
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {mediaFiles.map((item) => (
                <div
                  key={item.path}
                  className="yaru-card"
                  style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}
                >
                  <div
                    onClick={() => {
                      setSelectedPath(item.path);
                      setZoom(1);
                    }}
                    style={{
                      height: 105,
                      borderRadius: 8,
                      background: '#111116',
                      display: 'grid',
                      placeItems: 'center',
                      overflow: 'hidden',
                      cursor: 'pointer',
                    }}
                  >
                    {item.isPdf ? (
                      <FileText size={34} color="#F97316" />
                    ) : (
                      <img src={item.content} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    )}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name}
                    </span>
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{ padding: 4 }}
                      onClick={() => {
                        try {
                          setVfs((prev) => removeNode(prev, item.path, true));
                          if (selectedPath === item.path) setSelectedPath(null);
                        } catch {}
                      }}
                    >
                      <Trash2 size={12} color="#EF4444" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
            {ISO_DATA_WALLPAPERS().map((wp) => {
              const active = settings.wallpaperId === wp.id;
              return (
                <div
                  key={wp.id}
                  className="yaru-card"
                  style={{
                    padding: 8,
                    border: active ? '1.5px solid var(--yaru-accent)' : undefined,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    cursor: 'pointer',
                  }}
                  onClick={() => setSelectedWallpaperId(wp.id)}
                >
                  <img src={wp.src} alt={wp.name} style={{ width: '100%', height: 95, objectFit: 'cover', borderRadius: 8 }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600 }}>{wp.name}</span>
                    {active && <Check size={13} color="var(--yaru-accent)" />}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

import { ISO_DATA } from '../os/vfs';

function ISO_DATA_WALLPAPERS() {
  return ISO_DATA.wallpapers;
}

function ISO_WALLPAPER_LOOKUP(_currentId: string, selectedId: string) {
  return ISO_DATA.wallpapers.find((w) => w.id === selectedId) ?? null;
}
