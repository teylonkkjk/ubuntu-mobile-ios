import { Eraser, Image as ImageIcon, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { mkdir, writeFile } from '../os/vfs';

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

export function PaintApp() {
  const { setVfs, updateSettings } = useUbuntu();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const undoStackRef = useRef<string[]>([]);
  const drawingRef = useRef(false);

  const [color, setColor] = useState('#E95420');
  const [size, setSize] = useState(5);
  const [eraser, setEraser] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushUndo();
    drawingRef.current = true;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size;
    ctx.strokeStyle = eraser ? '#18181B' : color;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleUndo = () => {
    const prev = undoStackRef.current.pop();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!prev || !canvas || !ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
    img.src = prev;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    pushUndo();
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  const handleSave = (asWallpaper = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const filePath = `/home/ubuntu/Imagens/desenho_${Math.floor(Date.now() / 1000) % 10000}.png`;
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
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 8 }}>
      {/* Paleta + Ferramentas */}
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', alignItems: 'center', flexShrink: 0 }}>
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setEraser(false);
              setColor(c);
            }}
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: c,
              border: !eraser && color === c ? '3px solid #fff' : '1px solid rgba(255,255,255,0.25)',
              flexShrink: 0,
            }}
          />
        ))}
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {[2, 5, 10, 20].map((s) => (
          <button
            key={s}
            type="button"
            className={`yaru-btn ${size === s ? 'primary' : ''}`}
            style={{ padding: '4px 8px', fontSize: 11.5 }}
            onClick={() => setSize(s)}
          >
            {s}px
          </button>
        ))}
        <button
          type="button"
          className={`yaru-btn ${eraser ? 'primary' : ''}`}
          style={{ padding: '4px 8px', fontSize: 11.5 }}
          onClick={() => setEraser((v) => !v)}
        >
          <Eraser size={13} /> Borracha
        </button>
        <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={handleUndo}>
          <RotateCcw size={13} /> Desfazer
        </button>
        <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={handleClear}>
          <Trash2 size={13} color="#EF4444" /> Limpar
        </button>
      </div>

      {notice && (
        <div style={{ fontSize: 12, color: '#86EFAC', background: '#0B2419', padding: '6px 10px', borderRadius: 8 }}>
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
        <button type="button" className="yaru-btn primary" style={{ flex: 1 }} onClick={() => handleSave(false)}>
          <Save size={14} /> Salvar PNG em Imagens
        </button>
        <button type="button" className="yaru-btn" style={{ flex: 1 }} onClick={() => handleSave(true)}>
          <ImageIcon size={14} /> Usar como Wallpaper
        </button>
      </div>
    </div>
  );
}
