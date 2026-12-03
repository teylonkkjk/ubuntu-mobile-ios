import {
  ArrowLeft,
  Clock,
  Compass,
  ExternalLink,
  FileCode2,
  Globe,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { openUrlNative } from '../os/nativeBrowser';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes } from '../os/vfs';
import { bundleLocalHtml } from '../os/webBundler';

const CHROMIUM_BOOKMARKS_KEY = 'ubuntu_chromium_bookmarks_v1';
const CHROMIUM_HISTORY_KEY = 'ubuntu_chromium_history_v1';
const CHROMIUM_ENGINE_KEY = 'ubuntu_chromium_engine_v1';

interface BookmarkItem {
  title: string;
  url: string;
  emoji?: string;
}

interface HistoryItem {
  title: string;
  url: string;
  visitedAt: number;
}

type SearchEngineId = 'google' | 'duckduckgo' | 'bing' | 'youtube' | 'wikipedia';

const SEARCH_ENGINES: { id: SearchEngineId; label: string; template: (q: string) => string }[] = [
  { id: 'google', label: 'Google', template: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  { id: 'duckduckgo', label: 'DuckDuckGo', template: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
  { id: 'bing', label: 'Bing', template: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
  { id: 'youtube', label: 'YouTube', template: (q) => `https://m.youtube.com/results?search_query=${encodeURIComponent(q)}` },
  { id: 'wikipedia', label: 'Wikipedia', template: (q) => `https://pt.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}` },
];

const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  { title: 'Google', url: 'https://www.google.com', emoji: '🔎' },
  { title: 'YouTube', url: 'https://m.youtube.com', emoji: '▶️' },
  { title: 'Instagram', url: 'https://www.instagram.com', emoji: '📸' },
  { title: 'WhatsApp Web', url: 'https://web.whatsapp.com', emoji: '💬' },
  { title: 'ChatGPT', url: 'https://chatgpt.com', emoji: '🧠' },
  { title: 'GitHub', url: 'https://github.com', emoji: '🐙' },
  { title: 'Wikipedia PT', url: 'https://pt.wikipedia.org', emoji: '🌐' },
  { title: 'Mercado Livre', url: 'https://www.mercadolivre.com.br', emoji: '🛒' },
  { title: 'Ubuntu', url: 'https://ubuntu.com', emoji: '🐧' },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {}
  return fallback;
}

function shortTitleFromUrl(url: string): string {
  if (url.startsWith('file://') || url.startsWith('/')) {
    return url.split('/').pop() || 'Página Local';
  }
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return url.slice(0, 24);
  }
}

function resolveInputTarget(raw: string, engineId: SearchEngineId): { kind: 'local' | 'web'; target: string } {
  const s = raw.trim();
  if (!s) return { kind: 'web', target: 'https://www.google.com' };
  if (s.startsWith('file://')) return { kind: 'local', target: s.slice('file://'.length) };
  if (s.startsWith('/')) return { kind: 'local', target: s };
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) return { kind: 'web', target: s };
  if (!s.includes(' ') && s.includes('.') && !s.endsWith('.')) {
    return { kind: 'web', target: `https://${s}` };
  }
  const eng = SEARCH_ENGINES.find((e) => e.id === engineId) || SEARCH_ENGINES[0];
  return { kind: 'web', target: eng.template(s) };
}

export function ChromiumApp({ initialPath }: { initialPath?: string }) {
  const { vfs, installCustomApp, showToast } = useUbuntu();
  const [urlInput, setUrlInput] = useState(initialPath || '');
  const [localHtmlPath, setLocalHtmlPath] = useState<string | null>(() => {
    if (!initialPath) return null;
    if (initialPath.startsWith('/')) return initialPath;
    if (initialPath.startsWith('file://')) return initialPath.slice('file://'.length);
    return null;
  });
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => loadJson(CHROMIUM_BOOKMARKS_KEY, DEFAULT_BOOKMARKS));
  const [history, setHistory] = useState<HistoryItem[]>(() => loadJson(CHROMIUM_HISTORY_KEY, []));
  const [engine, setEngine] = useState<SearchEngineId>(() => loadJson(CHROMIUM_ENGINE_KEY, 'google'));
  const [addingBookmark, setAddingBookmark] = useState(false);
  const [bmTitle, setBmTitle] = useState('');
  const [bmUrl, setBmUrl] = useState('');
  const lastInitialRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    try {
      localStorage.setItem(CHROMIUM_BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {}
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(CHROMIUM_HISTORY_KEY, JSON.stringify(history.slice(0, 30)));
    } catch {}
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(CHROMIUM_ENGINE_KEY, JSON.stringify(engine));
    } catch {}
  }, [engine]);

  const localHtmlFiles = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu', '*.html').concat(findNodes(vfs, '/home/ubuntu', '*.htm'));
  }, [vfs]);

  const openWebUrl = (targetUrl: string, explicitTitle?: string) => {
    setLocalHtmlPath(null);
    setUrlInput(targetUrl);
    const title = explicitTitle || shortTitleFromUrl(targetUrl);
    setHistory((prev) => [
      { title, url: targetUrl, visitedAt: Date.now() },
      ...prev.filter((h) => h.url !== targetUrl).slice(0, 29),
    ]);
    void openUrlNative(targetUrl, '#0F172A');
  };

  const handleNavigate = (raw: string) => {
    const resolved = resolveInputTarget(raw, engine);
    if (resolved.kind === 'local') {
      setLocalHtmlPath(resolved.target);
      setUrlInput(resolved.target);
      return;
    }
    openWebUrl(resolved.target);
  };

  useEffect(() => {
    if (!initialPath || initialPath === lastInitialRef.current) return;
    lastInitialRef.current = initialPath;
    if (initialPath.startsWith('/')) {
      setLocalHtmlPath(initialPath);
      setUrlInput(initialPath);
    } else if (initialPath.startsWith('file://')) {
      const p = initialPath.slice('file://'.length);
      setLocalHtmlPath(p);
      setUrlInput(p);
    } else if (/^https?:\/\//i.test(initialPath)) {
      openWebUrl(initialPath);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  const handleInstallSiteAsApp = (rawTarget: string, customName?: string) => {
    const candidate = rawTarget.trim() || history[0]?.url || '';
    if (!candidate) {
      showToast('Digite um site ou abra uma página primeiro.');
      return;
    }
    const resolved = resolveInputTarget(candidate, engine);
    if (resolved.kind === 'local') {
      installCustomApp({
        name: customName || shortTitleFromUrl(resolved.target),
        description: `App HTML local (${resolved.target})`,
        category: 'local',
        kind: 'localHtml',
        target: resolved.target,
        openMode: 'embed',
        color: 'linear-gradient(135deg, #2563EB, #06B6D4)',
        emoji: '📄',
      });
      return;
    }
    const title = customName || shortTitleFromUrl(resolved.target);
    installCustomApp({
      name: title,
      description: resolved.target,
      category: 'tools',
      kind: 'url',
      target: resolved.target,
      openMode: 'native',
      color: 'linear-gradient(135deg, #2563EB, #1D4ED8)',
      emoji: '🌐',
    });
  };

  const handleAddBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bmUrl.trim()) return;
    const resolved = resolveInputTarget(bmUrl, engine);
    const title = bmTitle.trim() || shortTitleFromUrl(resolved.target);
    setBookmarks((prev) => [{ title, url: resolved.target, emoji: '⭐' }, ...prev]);
    setBmTitle('');
    setBmUrl('');
    setAddingBookmark(false);
    showToast(`Favorito adicionado: ${title}`);
  };

  const localHtmlContent = localHtmlPath ? bundleLocalHtml(vfs, localHtmlPath) || null : null;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, background: '#0F172A', color: '#F8FAFC' }}>
      {/* Barra de Navegação Chromium */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleNavigate(urlInput);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '8px 10px',
          background: '#1E293B',
          borderBottom: '1px solid #334155',
        }}
      >
        {localHtmlPath && (
          <button
            type="button"
            className="yaru-btn"
            style={{ padding: '6px 8px' }}
            onClick={() => setLocalHtmlPath(null)}
            title="Voltar para Início"
          >
            <ArrowLeft size={14} />
          </button>
        )}

        <div style={{ position: 'relative', flex: 1 }}>
          <Search
            size={14}
            color="#94A3B8"
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            className="yaru-input"
            style={{ paddingLeft: 30, fontSize: 16, background: '#0F172A', borderColor: '#334155' }}
            placeholder="Pesquisar ou digitar URL (ex: youtube.com)"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>

        <button type="submit" className="yaru-btn primary" style={{ padding: '7px 11px', fontSize: 12.5, background: '#2563EB' }}>
          Ir
        </button>

        <button
          type="button"
          className="yaru-btn"
          style={{ padding: '7px 9px', fontSize: 12 }}
          onClick={() => handleInstallSiteAsApp(urlInput)}
          title="Instalar site atual como App no Ubuntu"
        >
          <Plus size={14} /> App
        </button>
      </form>

      {localHtmlPath ? (
        localHtmlContent !== null ? (
          <iframe
            title={localHtmlPath}
            sandbox="allow-scripts allow-forms allow-modals"
            srcDoc={localHtmlContent}
            style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
          />
        ) : (
          <div style={{ padding: 20, color: '#FCA5A5', fontSize: 13 }}>
            Arquivo HTML local não encontrado: {localHtmlPath}
          </div>
        )
      ) : (
        <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Hero Chromium Nativo */}
          <div
            style={{
              borderRadius: 16,
              padding: 14,
              background: 'linear-gradient(135deg, rgba(37,99,235,0.22), rgba(6,182,212,0.16))',
              border: '1px solid rgba(59,130,246,0.35)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                width: 46,
                height: 46,
                borderRadius: 12,
                background: 'linear-gradient(135deg, #2563EB, #06B6D4)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <Compass size={26} color="#fff" />
            </div>
            <div>
              <strong style={{ fontSize: 15 }}>Chromium Ubuntu (Navegador Independente)</strong>
              <div style={{ fontSize: 12, color: '#BAE6FD', marginTop: 2 }}>
                Motor web próprio integrado ao Ubuntu Desktop — abre 100% dos sites (login, vídeos, YouTube, Instagram e apps web).
              </div>
            </div>
          </div>

          {/* Buscador */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto' }}>
            <span style={{ fontSize: 11.5, color: '#94A3B8', flexShrink: 0 }}>Buscador:</span>
            {SEARCH_ENGINES.map((se) => (
              <button
                key={se.id}
                type="button"
                className={`yaru-btn ${engine === se.id ? 'primary' : ''}`}
                style={{
                  padding: '4px 10px',
                  fontSize: 11.5,
                  flexShrink: 0,
                  background: engine === se.id ? '#2563EB' : undefined,
                }}
                onClick={() => setEngine(se.id)}
              >
                {se.label}
              </button>
            ))}
          </div>

          {/* Favoritos */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#94A3B8' }}>ATALHOS RÁPIDOS</span>
              <button
                type="button"
                className="yaru-btn"
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={() => setAddingBookmark((v) => !v)}
              >
                <Plus size={12} /> Favorito
              </button>
            </div>

            {addingBookmark && (
              <form
                onSubmit={handleAddBookmark}
                className="yaru-card"
                style={{ marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 6 }}
              >
                <input
                  className="yaru-input"
                  style={{ fontSize: 16 }}
                  placeholder="Nome do site (ex: Twitch)"
                  value={bmTitle}
                  onChange={(e) => setBmTitle(e.target.value)}
                />
                <input
                  className="yaru-input"
                  style={{ fontSize: 16 }}
                  placeholder="URL (ex: twitch.tv)"
                  value={bmUrl}
                  onChange={(e) => setBmUrl(e.target.value)}
                />
                <button type="submit" className="yaru-btn primary" style={{ background: '#2563EB' }}>
                  Salvar Favorito
                </button>
              </form>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {bookmarks.map((bm) => (
                <div
                  key={bm.url}
                  style={{
                    position: 'relative',
                    background: '#1E293B',
                    border: '1px solid #334155',
                    borderRadius: 12,
                    padding: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 5,
                    cursor: 'pointer',
                  }}
                  onClick={() => openWebUrl(bm.url, bm.title)}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setBookmarks((prev) => prev.filter((x) => x.url !== bm.url));
                    }}
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      border: 'none',
                      background: 'transparent',
                      color: '#64748B',
                      cursor: 'pointer',
                      padding: 2,
                    }}
                    aria-label="Remover favorito"
                  >
                    <X size={11} />
                  </button>
                  <span style={{ fontSize: 22 }}>{bm.emoji || '🌐'}</span>
                  <span style={{ fontSize: 11.5, fontWeight: 600, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>
                    {bm.title}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Histórico recente */}
          {history.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#94A3B8', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={12} /> HISTÓRICO RECENTE
                </span>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '3px 8px', fontSize: 11 }}
                  onClick={() => setHistory([])}
                >
                  <Trash2 size={11} /> Limpar
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {history.slice(0, 8).map((h) => (
                  <div
                    key={`${h.url}_${h.visitedAt}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: '#1E293B',
                      border: '1px solid #334155',
                    }}
                  >
                    <Globe size={15} color="#38BDF8" />
                    <div
                      style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                      onClick={() => openWebUrl(h.url, h.title)}
                    >
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{h.title}</div>
                      <div className="mono" style={{ fontSize: 10.5, color: '#94A3B8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {h.url}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{ padding: '4px 8px', fontSize: 11 }}
                      onClick={() => handleInstallSiteAsApp(h.url, h.title)}
                      title="Transformar em App no Desktop"
                    >
                      <Sparkles size={11} /> App
                    </button>
                    <button
                      type="button"
                      className="yaru-btn primary"
                      style={{ padding: '4px 8px', fontSize: 11, background: '#2563EB' }}
                      onClick={() => openWebUrl(h.url, h.title)}
                    >
                      <ExternalLink size={11} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Páginas HTML locais */}
          {localHtmlFiles.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#94A3B8', marginBottom: 6 }}>
                ARQUIVOS HTML LOCAIS (/HOME/UBUNTU)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {localHtmlFiles.map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    className="yaru-btn"
                    style={{ justifyContent: 'flex-start', padding: '8px 10px' }}
                    onClick={() => {
                      setLocalHtmlPath(fp);
                      setUrlInput(fp);
                    }}
                  >
                    <FileCode2 size={15} color="#38BDF8" />
                    <span className="mono" style={{ fontSize: 12 }}>{fp}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
