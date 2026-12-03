import {
  ArrowUpRight,
  Circle,
  Eraser,
  Image as ImageIcon,
  Minus,
  PaintBucket,
  Pen,
  Redo2,
  RotateCcw,
  Save,
  Sparkles,
  Square as SquareIcon,
  Trash2,
  Type,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, readFile, writeFile } from '../os/vfs';

const PALETTE = [
  '#FFFFFF',
  '#E95420',
  '#FACC15',
  '#22C55E',
  '#38BDF8',
  '#3B82F6',
  '#A855F7',
  '#EC4899',
  '#EF4444',
  '#111827',
];

type PaintTool = 'brush' | 'eraser' | 'line' | 'rect' | 'circle' | 'arrow' | 'fill' | 'text';
type PhotoFilter = 'bw' | 'sepia' | 'contrast' | 'bright';

function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillHex: string,
) {
  const sx = Math.max(0, Math.min(width - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(startY)));
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data;
  const startIdx = (sy * width + sx) * 4;
  const sr = d[startIdx];
  const sg = d[startIdx + 1];
  const sb = d[startIdx + 2];
  const [fr, fg, fb, fa] = hexToRgba(fillHex);
  if (Math.abs(sr - fr) < 6 && Math.abs(sg - fg) < 6 && Math.abs(sb - fb) < 6) return;

  const tol = 28;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  queue[tail++] = sy * width + sx;
  visited[sy * width + sx] = 1;

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    d[idx] = fr;
    d[idx + 1] = fg;
    d[idx + 2] = fb;
    d[idx + 3] = fa;

    const x = pos % width;
    const y = (pos - x) / width;
    const neighbors = [
      x > 0 ? pos - 1 : -1,
      x < width - 1 ? pos + 1 : -1,
      y > 0 ? pos - width : -1,
      y < height - 1 ? pos + width : -1,
    ];
    for (const nPos of neighbors) {
      if (nPos < 0 || visited[nPos]) continue;
      const ni = nPos * 4;
      if (
        Math.abs(d[ni] - sr) <= tol &&
        Math.abs(d[ni + 1] - sg) <= tol &&
        Math.abs(d[ni + 2] - sb) <= tol
      ) {
        visited[nPos] = 1;
        queue[tail++] = nPos;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function PaintApp() {
  const { vfs, setVfs, updateSettings } = useUbuntu();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const drawingRef = useRef(false);
  const shapeOriginRef = useRef<{ x: number; y: number } | null>(null);
  const snapshotRef = useRef<ImageData | null>(null);

  const [tool, setTool] = useState<PaintTool>('brush');
  const [color, setColor] = useState('#E95420');
  const [size, setSize] = useState(5);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPhotoMenu, setShowPhotoMenu] = useState(false);

  const galleryImages = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu/Imagens').filter(
      (p) => /\.(png|jpe?g|webp|gif)$/i.test(p) && (readFile(vfs, p) || '').startsWith('data:'),
    );
  }, [vfs]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  const pushUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    undoStackRef.current.push(canvas.toDataURL('image/png'));
    if (undoStackRef.current.length > 15) undoStackRef.current.shift();
    redoStackRef.current = [];
  };

  const restoreDataUrl = (dataUrl: string) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = dataUrl;
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const drawShape = (
    ctx: CanvasRenderingContext2D,
    t: PaintTool,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (t === 'line' || t === 'arrow') {
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      if (t === 'arrow') {
        const angle = Math.atan2(y1 - y0, x1 - x0);
        const head = Math.max(14, size * 3);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle - Math.PI / 6), y1 - head * Math.sin(angle - Math.PI / 6));
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(angle + Math.PI / 6), y1 - head * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      }
    } else if (t === 'rect') {
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    } else if (t === 'circle') {
      const rx = Math.abs(x1 - x0) / 2;
      const ry = Math.abs(y1 - y0) / 2;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { x, y } = getCoords(e);

    if (tool === 'fill') {
      pushUndo();
      floodFillCanvas(ctx, canvas.width, canvas.height, x, y, color);
      return;
    }
    if (tool === 'text') {
      const txt = window.prompt('Digite o texto para inserir na imagem:');
      if (txt) {
        pushUndo();
        ctx.fillStyle = color;
        ctx.font = `bold ${Math.max(22, size * 4)}px sans-serif`;
        ctx.fillText(txt, x, y);
      }
      return;
    }

    pushUndo();
    drawingRef.current = true;
    shapeOriginRef.current = { x, y };
    if (tool === 'brush' || tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size;
      ctx.strokeStyle = tool === 'eraser' ? '#18181B' : color;
    } else {
      snapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    if (tool === 'brush' || tool === 'eraser') {
      ctx.lineTo(x, y);
      ctx.stroke();
    } else if (shapeOriginRef.current && snapshotRef.current) {
      ctx.putImageData(snapshotRef.current, 0, 0);
      drawShape(ctx, tool, shapeOriginRef.current.x, shapeOriginRef.current.y, x, y);
    }
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    shapeOriginRef.current = null;
    snapshotRef.current = null;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const prev = undoStackRef.current.pop();
    if (!prev || !canvas) return;
    redoStackRef.current.push(canvas.toDataURL('image/png'));
    restoreDataUrl(prev);
  };

  const handleRedo = () => {
    const canvas = canvasRef.current;
    const next = redoStackRef.current.pop();
    if (!next || !canvas) return;
    undoStackRef.current.push(canvas.toDataURL('image/png'));
    restoreDataUrl(next);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushUndo();
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const openPhotoOnCanvas = (imgPath: string) => {
    const src = readFile(vfs, imgPath);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!src || !canvas || !ctx) return;
    pushUndo();
    const img = new Image();
    img.onload = () => {
      ctx.fillStyle = '#09090B';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const ratio = Math.min(canvas.width / img.width, canvas.height / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
      setNotice(`Editando: ${imgPath.split('/').pop()}`);
      setShowPhotoMenu(false);
    };
    img.src = src;
  };

  const applyFilter = (f: PhotoFilter) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushUndo();
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      if (f === 'bw') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        d[i] = d[i + 1] = d[i + 2] = lum;
      } else if (f === 'sepia') {
        d[i] = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
        d[i + 1] = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
        d[i + 2] = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
      } else if (f === 'contrast') {
        const factor = 1.35;
        d[i] = Math.max(0, Math.min(255, (r - 128) * factor + 128));
        d[i + 1] = Math.max(0, Math.min(255, (g - 128) * factor + 128));
        d[i + 2] = Math.max(0, Math.min(255, (b - 128) * factor + 128));
      } else if (f === 'bright') {
        d[i] = Math.min(255, r + 24);
        d[i + 1] = Math.min(255, g + 24);
        d[i + 2] = Math.min(255, b + 24);
      }
    }
    ctx.putImageData(img, 0, 0);
  };

  const handleSave = (asWallpaper = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const filePath = `/home/ubuntu/Imagens/arte_${Math.floor(Date.now() / 1000) % 10000}.png`;
    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Imagens', true), filePath, dataUrl, false));
    if (asWallpaper) {
      updateSettings({ customWallpaperSrc: dataUrl });
      setNotice(`Salvo em ${filePath} e definido como Papel de Parede!`);
    } else {
      setNotice(`Imagem salva em ${filePath}`);
    }
    window.setTimeout(() => setNotice(null), 2600);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 8, gap: 6 }}>
      {/* Paleta + Ferramentas */}
      <div style={{ display: 'flex', gap: 5, overflowX: 'auto', alignItems: 'center', flexShrink: 0 }}>
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              if (tool === 'eraser') setTool('brush');
              setColor(c);
            }}
            style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: c,
              border: tool !== 'eraser' && color === c ? '3px solid #fff' : '1px solid rgba(255,255,255,0.25)',
              flexShrink: 0,
            }}
          />
        ))}
        {[2, 5, 10, 18].map((s) => (
          <button
            key={s}
            type="button"
            className={`yaru-btn ${size === s ? 'primary' : ''}`}
            style={{ padding: '2px 7px', fontSize: 11, flexShrink: 0 }}
            onClick={() => setSize(s)}
          >
            {s}px
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 5, overflowX: 'auto', alignItems: 'center', flexShrink: 0 }}>
        {[
          { id: 'brush' as const, icon: Pen, label: 'Pincel' },
          { id: 'eraser' as const, icon: Eraser, label: 'Borracha' },
          { id: 'line' as const, icon: Minus, label: 'Linha' },
          { id: 'arrow' as const, icon: ArrowUpRight, label: 'Seta' },
          { id: 'rect' as const, icon: SquareIcon, label: 'Retâng.' },
          { id: 'circle' as const, icon: Circle, label: 'Círculo' },
          { id: 'fill' as const, icon: PaintBucket, label: 'Balde' },
          { id: 'text' as const, icon: Type, label: 'Texto' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`yaru-btn ${tool === t.id ? 'primary' : ''}`}
            style={{ padding: '4px 7px', fontSize: 11, flexShrink: 0 }}
            onClick={() => setTool(t.id)}
          >
            <t.icon size={12} /> {t.label}
          </button>
        ))}
        <button type="button" className="yaru-btn" style={{ padding: '4px 7px', flexShrink: 0 }} onClick={handleUndo} title="Desfazer">
          <RotateCcw size={12} />
        </button>
        <button type="button" className="yaru-btn" style={{ padding: '4px 7px', flexShrink: 0 }} onClick={handleRedo} title="Refazer">
          <Redo2 size={12} />
        </button>
        <button type="button" className="yaru-btn" style={{ padding: '4px 7px', flexShrink: 0 }} onClick={handleClear} title="Limpar">
          <Trash2 size={12} color="#EF4444" />
        </button>
      </div>

      {/* Barra Editor de Fotos */}
      <div style={{ display: 'flex', gap: 5, overflowX: 'auto', alignItems: 'center', flexShrink: 0 }}>
        <button
          type="button"
          className={`yaru-btn ${showPhotoMenu ? 'primary' : ''}`}
          style={{ padding: '3px 8px', fontSize: 11, flexShrink: 0 }}
          onClick={() => setShowPhotoMenu((v) => !v)}
        >
          <ImageIcon size={12} /> Abrir Foto ({galleryImages.length})
        </button>
        <span style={{ fontSize: 11, color: 'var(--yaru-text-dim)', display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
          <Sparkles size={11} /> Filtros:
        </span>
        {[
          { id: 'bw' as const, label: 'P&B' },
          { id: 'sepia' as const, label: 'Sépia' },
          { id: 'contrast' as const, label: 'Contraste+' },
          { id: 'bright' as const, label: 'Brilho+' },
        ].map((fl) => (
          <button
            key={fl.id}
            type="button"
            className="yaru-btn"
            style={{ padding: '3px 7px', fontSize: 11, flexShrink: 0 }}
            onClick={() => applyFilter(fl.id)}
          >
            {fl.label}
          </button>
        ))}
      </div>

      {showPhotoMenu && (
        <div className="yaru-card" style={{ display: 'flex', gap: 6, overflowX: 'auto', padding: 6 }}>
          {galleryImages.length === 0 ? (
            <span style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>Nenhuma imagem em /home/ubuntu/Imagens</span>
          ) : (
            galleryImages.map((p) => (
              <button
                key={p}
                type="button"
                className="yaru-btn"
                style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }}
                onClick={() => openPhotoOnCanvas(p)}
              >
                {p.split('/').pop()}
              </button>
            ))
          )}
        </div>
      )}

      {notice && (
        <div style={{ fontSize: 12, color: '#86EFAC', background: '#0B2419', padding: '5px 9px', borderRadius: 8 }}>
          {notice}
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0, display: 'flex', borderRadius: 12, overflow: 'hidden', border: '1px solid var(--yaru-border)' }}>
        <canvas
          ref={canvasRef}
          width={720}
          height={960}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ width: '100%', height: '100%', touchAction: 'none', display: 'block', background: '#18181B' }}
        />
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="yaru-btn primary" style={{ flex: 1, fontSize: 12 }} onClick={() => handleSave(false)}>
          <Save size={13} /> Salvar em Imagens
        </button>
        <button type="button" className="yaru-btn" style={{ flex: 1, fontSize: 12 }} onClick={() => handleSave(true)}>
          <ImageIcon size={13} /> Usar Wallpaper
        </button>
      </div>
    </div>
  );
}
