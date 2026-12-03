import { BookOpen, Bookmark, Minus, Plus, Square, Upload, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { speakText, stopSpeaking } from '../os/nativeSystem';
import { useUbuntu } from '../os/useUbuntuStore';
import { readFile, type VfsNode } from '../os/vfs';
import { extractZipArchive } from '../os/zipEngine';

const READER_META_KEY = 'ubuntu_reader_meta_v1';

interface BookMeta {
  bookmarks: number[];
  scrollPct: number;
}

type ReaderTheme = 'dark' | 'sepia' | 'light';

function collectBookPaths(node: VfsNode, base: string): string[] {
  if (node.type === 'file') {
    return /\.(txt|md|markdown|epub)$/i.test(base) ? [base] : [];
  }
  const out: string[] = [];
  for (const child of Object.values(node.children || {})) {
    const childPath = base === '/' ? `/${child.name}` : `${base}/${child.name}`;
    out.push(...collectBookPaths(child, childPath));
  }
  return out;
}

function stripHtmlForReader(raw: string): string {
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|br|section)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeDataUrlBytes(raw: string): Uint8Array {
  const comma = raw.indexOf(',');
  const b64 = comma >= 0 ? raw.slice(comma + 1) : raw;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const SAMPLE_BOOK = `# Guia Rápido do Ubuntu Mobile

Bem-vindo ao Leitor de eBooks do Ubuntu 26.04 Mobile!

Você pode abrir arquivos .txt, .md e .epub diretamente do sistema de arquivos (/home/ubuntu) ou importar um livro do seu iPhone tocando no botão Importar.

Recursos incluídos:
• Temas de leitura: Noturno, Sépia e Claro.
• Controle de tamanho da fonte.
• Marcadores de página e progresso salvo automaticamente.
• Leitura em voz alta (TTS nativo) para ouvir seus documentos ou livros sem precisar olhar para a tela.`;

export function ReaderApp() {
  const { vfs, showToast, guestMode } = useUbuntu();
  const vfsBooks = useMemo(() => collectBookPaths(vfs, ''), [vfs]);

  const [selectedTitle, setSelectedTitle] = useState('Guia Ubuntu.md');
  const [content, setContent] = useState(SAMPLE_BOOK);
  const [theme, setTheme] = useState<ReaderTheme>('sepia');
  const [fontSize, setFontSize] = useState(16);
  const [scrollPct, setScrollPct] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [metaMap, setMetaMap] = useState<Record<string, BookMeta>>(() => {
    try {
      const raw = localStorage.getItem(READER_META_KEY);
      return raw ? (JSON.parse(raw) as Record<string, BookMeta>) : {};
    } catch {
      return {};
    }
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(READER_META_KEY, JSON.stringify(metaMap));
    } catch {
      // ignore
    }
  }, [metaMap, guestMode]);

  useEffect(() => {
    return () => {
      void stopSpeaking();
    };
  }, []);

  const loadFromVfs = async (path: string) => {
    if (!path) return;
    const raw = readFile(vfs, path);
    if (raw === null) return;
    setSelectedTitle(path);
    if (path.toLowerCase().endsWith('.epub')) {
      try {
        const bytes = raw.startsWith('data:') ? decodeDataUrlBytes(raw) : new TextEncoder().encode(raw);
        const entries = await extractZipArchive(bytes);
        const dec = new TextDecoder();
        const chapters = entries
          .filter((e) => /\.(xhtml|html|htm)$/i.test(e.path) && !/nav\.xhtml$/i.test(e.path))
          .sort((a, b) => a.path.localeCompare(b.path))
          .map((e) => stripHtmlForReader(dec.decode(e.data)))
          .filter(Boolean);
        setContent(chapters.join('\n\n──────────\n\n') || 'EPUB sem capítulos legíveis em HTML/XHTML.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Falha ao abrir EPUB.');
      }
    } else {
      setContent(raw);
    }
    const savedPct = metaMap[path]?.scrollPct || 0;
    setScrollPct(savedPct);
    window.setTimeout(() => {
      if (scrollRef.current) {
        const max = Math.max(0, scrollRef.current.scrollHeight - scrollRef.current.clientHeight);
        scrollRef.current.scrollTop = (savedPct / 100) * max;
      }
    }, 40);
  };

  const handleImportLocal = async (file: File | undefined) => {
    if (!file) return;
    setSelectedTitle(file.name);
    if (file.name.toLowerCase().endsWith('.epub')) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const entries = await extractZipArchive(bytes);
        const dec = new TextDecoder();
        const chapters = entries
          .filter((e) => /\.(xhtml|html|htm)$/i.test(e.path) && !/nav\.xhtml$/i.test(e.path))
          .sort((a, b) => a.path.localeCompare(b.path))
          .map((e) => stripHtmlForReader(dec.decode(e.data)))
          .filter(Boolean);
        setContent(chapters.join('\n\n──────────\n\n') || 'EPUB sem texto extraível.');
        showToast(`EPUB "${file.name}" carregado (${chapters.length} seções).`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao extrair EPUB.');
      }
    } else {
      setContent(await file.text());
      showToast(`"${file.name}" aberto.`);
    }
    setScrollPct(0);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  const onScrollBody = () => {
    const el = scrollRef.current;
    if (!el) return;
    const max = Math.max(1, el.scrollHeight - el.clientHeight);
    const pct = Math.min(100, Math.max(0, Math.round((el.scrollTop / max) * 100)));
    setScrollPct(pct);
    setMetaMap((prev) => ({
      ...prev,
      [selectedTitle]: {
        bookmarks: prev[selectedTitle]?.bookmarks || [],
        scrollPct: pct,
      },
    }));
  };

  const addBookmark = () => {
    setMetaMap((prev) => {
      const cur = prev[selectedTitle] || { bookmarks: [], scrollPct };
      if (cur.bookmarks.includes(scrollPct)) return prev;
      return {
        ...prev,
        [selectedTitle]: { ...cur, bookmarks: [...cur.bookmarks, scrollPct].sort((a, b) => a - b) },
      };
    });
    showToast(`Marcador salvo em ${scrollPct}%`);
  };

  const jumpToBookmark = (pct: number) => {
    if (!scrollRef.current) return;
    const max = Math.max(0, scrollRef.current.scrollHeight - scrollRef.current.clientHeight);
    scrollRef.current.scrollTop = (pct / 100) * max;
    setScrollPct(pct);
  };

  const toggleSpeech = async () => {
    if (speaking) {
      await stopSpeaking();
      setSpeaking(false);
    } else {
      setSpeaking(true);
      await speakText(content.slice(0, 6000));
    }
  };

  const themeStyle =
    theme === 'sepia'
      ? { background: '#F4ECD8', color: '#3B2F23' }
      : theme === 'light'
        ? { background: '#FAFAFA', color: '#18181B' }
        : { background: '#141419', color: '#E5E7EB' };

  const currentBookmarks = metaMap[selectedTitle]?.bookmarks || [];

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 8 }}>
      <div className="yaru-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 }}>
        <BookOpen size={15} color="var(--yaru-accent)" />
        <select
          className="yaru-input mono"
          style={{ flex: 1, minWidth: 150, fontSize: 12.5 }}
          value={vfsBooks.includes(selectedTitle) ? selectedTitle : ''}
          onChange={(e) => void loadFromVfs(e.target.value)}
        >
          <option value="">Abrir do VFS...</option>
          {vfsBooks.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.markdown,.epub"
          style={{ display: 'none' }}
          onChange={(e) => {
            void handleImportLocal(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="yaru-btn" style={{ padding: '6px 9px', fontSize: 12 }} onClick={() => fileInputRef.current?.click()}>
          <Upload size={13} /> Importar
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 }}>
        {(['sepia', 'dark', 'light'] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`yaru-btn ${theme === t ? 'primary' : ''}`}
            style={{ padding: '5px 9px', fontSize: 11.5 }}
            onClick={() => setTheme(t)}
          >
            {t === 'sepia' ? 'Sépia' : t === 'dark' ? 'Noturno' : 'Claro'}
          </button>
        ))}
        <button type="button" className="yaru-btn" style={{ padding: '5px 8px' }} onClick={() => setFontSize((f) => Math.max(12, f - 2))}>
          <Minus size={13} />
        </button>
        <span className="mono" style={{ fontSize: 11.5 }}>{fontSize}px</span>
        <button type="button" className="yaru-btn" style={{ padding: '5px 8px' }} onClick={() => setFontSize((f) => Math.min(28, f + 2))}>
          <Plus size={13} />
        </button>
        <button type="button" className="yaru-btn" style={{ padding: '5px 9px', fontSize: 11.5 }} onClick={addBookmark}>
          <Bookmark size={13} /> {scrollPct}%
        </button>
        <button
          type="button"
          className={`yaru-btn ${speaking ? 'primary' : ''}`}
          style={{ padding: '5px 9px', fontSize: 11.5 }}
          onClick={() => void toggleSpeech()}
        >
          {speaking ? <><Square size={12} /> Parar</> : <><Volume2 size={13} /> Ouvir</>}
        </button>
      </div>

      {currentBookmarks.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flexShrink: 0 }}>
          {currentBookmarks.map((pct) => (
            <button key={pct} type="button" className="yaru-pill" style={{ cursor: 'pointer', fontSize: 11 }} onClick={() => jumpToBookmark(pct)}>
              🔖 {pct}%
            </button>
          ))}
        </div>
      )}

      <div
        ref={scrollRef}
        onScroll={onScrollBody}
        style={{
          ...themeStyle,
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          borderRadius: 14,
          padding: '18px 16px',
          fontSize,
          lineHeight: 1.65,
          whiteSpace: 'pre-wrap',
          border: '1px solid var(--yaru-border)',
          fontFamily: 'Georgia, "Times New Roman", serif',
        }}
      >
        {content}
      </div>

      <div style={{ height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.1)', overflow: 'hidden', flexShrink: 0 }}>
        <div style={{ width: `${scrollPct}%`, height: '100%', background: 'var(--yaru-accent)', transition: 'width 150ms ease' }} />
      </div>
    </div>
  );
}
