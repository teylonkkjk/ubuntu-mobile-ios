import { Camera, Copy, FileText, Globe, Image as ImageIcon, Plus, Printer, QrCode, Sparkles } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { normalizeAppUrl } from '../os/appStoreCatalog';
import { openUrlNative } from '../os/nativeBrowser';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, readFile, writeFile } from '../os/vfs';

type Tab = 'qr' | 'img' | 'pdf';

interface BarcodeResult {
  rawValue: string;
}

declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => {
      detect: (source: ImageBitmapSource) => Promise<BarcodeResult[]>;
    };
  }
}

export function QrConverterApp() {
  const { vfs, setVfs, copyToClipboard, installCustomApp, showToast } = useUbuntu();
  const [tab, setTab] = useState<Tab>('qr');

  // QR Reader / Generator
  const [qrInput, setQrInput] = useState('https://ubuntu.com');
  const [scannedText, setScannedText] = useState('');
  const [qrStatus, setQrStatus] = useState<string | null>(null);
  const qrFileRef = useRef<HTMLInputElement | null>(null);

  // Image converter
  const images = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu', '*.png')
      .concat(findNodes(vfs, '/home/ubuntu', '*.jpg'))
      .concat(findNodes(vfs, '/home/ubuntu', '*.jpeg'))
      .concat(findNodes(vfs, '/home/ubuntu', '*.webp'));
  }, [vfs]);
  const [selectedImg, setSelectedImg] = useState('');
  const [targetFmt, setTargetFmt] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/jpeg');
  const [maxWidth, setMaxWidth] = useState(1280);
  const [quality, setQuality] = useState(85);
  const [convertedPath, setConvertedPath] = useState<string | null>(null);

  // PDF / Export HTML
  const docs = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu', '*.md').concat(findNodes(vfs, '/home/ubuntu', '*.txt'));
  }, [vfs]);
  const [selectedDoc, setSelectedDoc] = useState(docs[0] || '');

  const handleScanQrImage = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setQrStatus('Analisando imagem...');
    try {
      if (!window.BarcodeDetector) {
        setQrStatus('Este WebView não suporta leitura automática BarcodeDetector; cole o texto abaixo manualmente.');
        return;
      }
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const bitmap = await createImageBitmap(file);
      const found = await detector.detect(bitmap);
      if (found.length === 0) {
        setQrStatus('Nenhum QR Code encontrado na imagem.');
      } else {
        setScannedText(found[0].rawValue);
        setQrStatus('QR Code lido com sucesso!');
      }
    } catch (err) {
      setQrStatus(`Falha ao ler QR: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const convertSelectedImage = () => {
    const path = selectedImg || images[0];
    if (!path) {
      showToast('Nenhuma imagem encontrada em /home/ubuntu.');
      return;
    }
    const src = readFile(vfs, path);
    if (!src) return;
    const img = new Image();
    img.onload = () => {
      let w = img.width;
      let h = img.height;
      if (maxWidth > 0 && w > maxWidth) {
        h = Math.round((h * maxWidth) / w);
        w = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const outUrl = canvas.toDataURL(targetFmt, quality / 100);
      const ext = targetFmt === 'image/png' ? 'png' : targetFmt === 'image/webp' ? 'webp' : 'jpg';
      const base = path.split('/').pop()?.replace(/\.[^.]+$/, '') || 'imagem';
      const dest = `/home/ubuntu/Imagens/${base}_conv_${Date.now().toString(36)}.${ext}`;
      setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Imagens', true), dest, outUrl, false));
      setConvertedPath(dest);
      showToast(`Convertido -> ${dest}`);
    };
    img.src = src;
  };

  const docContent = selectedDoc ? readFile(vfs, selectedDoc) || '' : '';

  const exportDocAsHtmlPrint = () => {
    if (!selectedDoc) return;
    const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${selectedDoc}</title>
<style>body{font-family:system-ui,sans-serif;max-width:740px;margin:32px auto;line-height:1.6;color:#111;padding:0 16px}pre{white-space:pre-wrap;background:#f4f4f5;padding:16px;border-radius:10px}</style>
</head><body><h2>${selectedDoc}</h2><pre>${docContent.replace(/</g, '&lt;')}</pre></body></html>`;
    const base = selectedDoc.split('/').pop()?.replace(/\.[^.]+$/, '') || 'documento';
    const dest = `/home/ubuntu/Documentos/${base}_print.html`;
    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Documentos', true), dest, html, false));
    showToast(`Gerado para impressão/PDF em ${dest}`);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <input
        ref={qrFileRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleScanQrImage(e.target.files);
          e.target.value = '';
        }}
      />

      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'qr' as const, label: 'QR Code', icon: QrCode },
          { id: 'img' as const, label: 'Converter Imagem', icon: ImageIcon },
          { id: 'pdf' as const, label: 'Exportar PDF/HTML', icon: FileText },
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

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === 'qr' && (
          <>
            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Ler QR Code (Câmera ou Foto)</strong>
              <button type="button" className="yaru-btn primary" onClick={() => qrFileRef.current?.click()}>
                <Camera size={15} /> Escanear Foto / QR
              </button>
              {qrStatus && <div style={{ fontSize: 12, color: '#93C5FD' }}>{qrStatus}</div>}
              <input
                className="yaru-input"
                style={{ fontSize: 16 }}
                placeholder="Texto ou URL do QR Code..."
                value={scannedText}
                onChange={(e) => setScannedText(e.target.value)}
              />
              {scannedText.trim() && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="yaru-btn primary"
                    style={{ fontSize: 12 }}
                    onClick={() => void openUrlNative(normalizeAppUrl(scannedText))}
                  >
                    <Globe size={13} /> Abrir no Chromium
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      const url = normalizeAppUrl(scannedText);
                      installCustomApp({
                        name: url.replace(/^https?:\/\//i, '').split('/')[0] || 'QR App',
                        description: url,
                        category: 'tools',
                        kind: 'url',
                        target: url,
                        openMode: 'native',
                        color: 'linear-gradient(135deg, #2563EB, #06B6D4)',
                        emoji: '🔗',
                      });
                    }}
                  >
                    <Plus size={13} /> Instalar App
                  </button>
                  <button type="button" className="yaru-btn" style={{ fontSize: 12 }} onClick={() => copyToClipboard(scannedText)}>
                    <Copy size={13} /> Copiar
                  </button>
                </div>
              )}
            </div>

            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
              <strong style={{ alignSelf: 'flex-start', fontSize: 13.5 }}>Gerar QR Code</strong>
              <input
                className="yaru-input"
                style={{ fontSize: 16 }}
                placeholder="Digite URL ou texto..."
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
              />
              {qrInput.trim() && (
                <img
                  alt="QR Code"
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrInput)}`}
                  style={{ width: 180, height: 180, borderRadius: 12, background: '#fff', padding: 8 }}
                />
              )}
            </div>
          </>
        )}

        {tab === 'img' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <strong style={{ fontSize: 13.5 }}>Conversor e Compressor de Imagens</strong>
            <select
              className="yaru-input"
              style={{ fontSize: 16 }}
              value={selectedImg || images[0] || ''}
              onChange={(e) => setSelectedImg(e.target.value)}
            >
              {images.length === 0 ? (
                <option value="">Nenhuma imagem em /home/ubuntu</option>
              ) : (
                images.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))
              )}
            </select>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <select
                className="yaru-input"
                style={{ fontSize: 16 }}
                value={targetFmt}
                onChange={(e) => setTargetFmt(e.target.value as typeof targetFmt)}
              >
                <option value="image/jpeg">JPG</option>
                <option value="image/png">PNG</option>
                <option value="image/webp">WebP</option>
              </select>
              <select
                className="yaru-input"
                style={{ fontSize: 16 }}
                value={maxWidth}
                onChange={(e) => setMaxWidth(Number(e.target.value))}
              >
                <option value={0}>Tamanho Original</option>
                <option value={1280}>HD (1280px)</option>
                <option value={800}>Web (800px)</option>
                <option value={480}>Compacta (480px)</option>
              </select>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span>Qualidade (JPG/WebP)</span>
                <span>{quality}%</span>
              </div>
              <input type="range" min={40} max={95} value={quality} onChange={(e) => setQuality(Number(e.target.value))} style={{ width: '100%' }} />
            </div>

            <button type="button" className="yaru-btn primary" onClick={convertSelectedImage} disabled={images.length === 0}>
              <Sparkles size={14} /> Converter e Salvar em Imagens
            </button>
            {convertedPath && (
              <div className="mono" style={{ fontSize: 11.5, color: '#4ADE80' }}>Salvo: {convertedPath}</div>
            )}
          </div>
        )}

        {tab === 'pdf' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <strong style={{ fontSize: 13.5 }}>Exportar Documento para PDF / Impressão</strong>
            <select
              className="yaru-input"
              style={{ fontSize: 16 }}
              value={selectedDoc}
              onChange={(e) => setSelectedDoc(e.target.value)}
            >
              {docs.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <pre className="mono" style={{ maxHeight: 200, overflowY: 'auto', background: '#0B0B10', padding: 10, borderRadius: 8, fontSize: 11.5, margin: 0, whiteSpace: 'pre-wrap' }}>
              {docContent || 'Selecione um documento.'}
            </pre>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="yaru-btn primary" style={{ flex: 1 }} onClick={exportDocAsHtmlPrint}>
                Gerar HTML Imprimível
              </button>
              <button type="button" className="yaru-btn" onClick={() => window.print()}>
                <Printer size={14} /> Imprimir / PDF
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
