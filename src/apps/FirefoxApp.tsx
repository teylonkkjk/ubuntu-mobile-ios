import { Capacitor, CapacitorHttp } from '@capacitor/core';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ExternalLink,
  FileCode2,
  Globe,
  Home,
  Plus,
  RotateCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, readFile } from '../os/vfs';

const FIREFOX_BOOKMARKS_KEY = 'ubuntu_firefox_bookmarks_v1';

interface BookmarkItem {
  title: string;
  url: string;
}

const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  { title: 'Ubuntu Oficial', url: 'https://ubuntu.com' },
  { title: 'Wikipedia PT', url: 'https://pt.wikipedia.org' },
  { title: 'MDN Web Docs', url: 'https://developer.mozilla.org/pt-BR/' },
  { title: 'Python Docs', url: 'https://docs.python.org/3/' },
  { title: 'GitHub', url: 'https://github.com' },
  { title: 'DuckDuckGo', url: 'https://html.duckduckgo.com/html/' },
];

const FRAME_BLOCKED_HOSTS = [
  'github.com',
  'google.com',
  'www.google.com',
  'stackoverflow.com',
  'docs.python.org',
  'html.duckduckgo.com',
  'duckduckgo.com',
  'ubuntu.com',
  'developer.mozilla.org',
];

function loadBookmarks(): BookmarkItem[] {
  try {
    const raw = localStorage.getItem(FIREFOX_BOOKMARKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BookmarkItem[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_BOOKMARKS;
}

interface BrowserTab {
  id: string;
  title: string;
  url: string;
  history: string[];
  historyIdx: number;
  readerMode: boolean;
  readerHtml?: string;
  loading?: boolean;
  error?: string;
}

function normalizeBrowserInput(rawInput: string): string {
  const s = rawInput.trim();
  if (!s || s === 'about:home') return 'about:home';
  if (s.startsWith('file://')) return s;
  if (s.startsWith('/')) return `file://${s}`;
  if (/^https?:\/\//i.test(s)) return s;
  if (!s.includes(' ') && s.includes('.') && !s.endsWith('.')) {
    return `https://${s}`;
  }
  return `https://html.duckduckgo.com/html/?q=${encodeURIComponent(s)}`;
}

function shortTitleForUrl(url: string): string {
  if (url === 'about:home') return 'Nova Aba';
  if (url.startsWith('file://')) return url.split('/').pop() || 'Arquivo';
  try {
    const parsed = new URL(url);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return url.slice(0, 22);
  }
}

function shouldPreferReader(url: string): boolean {
  if (!url.startsWith('http')) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return FRAME_BLOCKED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function injectBaseTag(html: string, baseUrl: string): string {
  const baseTag = `<base href="${baseUrl}" target="_self">`;
  if (/<head[\s>]/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>${baseTag}`);
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8">${baseTag}</head><body>${html}</body></html>`;
}

export function FirefoxApp({ initialPath }: { initialPath?: string }) {
  const { vfs } = useUbuntu();
  const initialUrl = initialPath ? normalizeBrowserInput(initialPath) : 'about:home';

  const makeTab = (url: string): BrowserTab => ({
    id: `ff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: shortTitleForUrl(url),
    url,
    history: [url],
    historyIdx: 0,
    readerMode: shouldPreferReader(url),
  });

  const [tabs, setTabs] = useState<BrowserTab[]>(() => [makeTab(initialUrl)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(loadBookmarks);
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [homeQuery, setHomeQuery] = useState('');

  const lastInitialRef = useRef<string | undefined>(initialPath);

  useEffect(() => {
    try {
      localStorage.setItem(FIREFOX_BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {}
  }, [bookmarks]);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const localHtmlFiles = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu', '*.html').concat(
      findNodes(vfs, '/home/ubuntu', '*.htm'),
    );
  }, [vfs]);

  const updateTab = (id: string, patch: Partial<BrowserTab>) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const fetchReaderHtml = async (tabId: string, url: string) => {
    updateTab(tabId, { loading: true, error: undefined, readerMode: true });
    try {
      let html = '';
      if (Capacitor.isNativePlatform()) {
        const resp = await CapacitorHttp.get({
          url,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Firefox/135.0',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          },
          connectTimeout: 10000,
          readTimeout: 20000,
        });
        html = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data);
      } else {
        const resp = await fetch(url);
        html = await resp.text();
      }
      updateTab(tabId, {
        loading: false,
        readerMode: true,
        readerHtml: injectBaseTag(html, url),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateTab(tabId, {
        loading: false,
        readerMode: true,
        error: `Não foi possível carregar via Leitor (${msg}). Toque em "Abrir no Safari" ou desative o Modo Leitor para tentar via iframe.`,
      });
    }
  };

  const navigateTab = (rawTarget: string, forceReader?: boolean) => {
    const url = normalizeBrowserInput(rawTarget);
    const useReader = forceReader ?? shouldPreferReader(url);
    const nextHistory = activeTab.history.slice(0, activeTab.historyIdx + 1);
    if (nextHistory[nextHistory.length - 1] !== url) nextHistory.push(url);

    updateTab(activeTab.id, {
      url,
      title: shortTitleForUrl(url),
      history: nextHistory,
      historyIdx: nextHistory.length - 1,
      readerMode: useReader,
      readerHtml: undefined,
      error: undefined,
      loading: false,
    });
    setUrlInput(url);

    if (url.startsWith('http') && useReader) {
      void fetchReaderHtml(activeTab.id, url);
    }
  };

  useEffect(() => {
    if (!initialPath || initialPath === lastInitialRef.current) return;
    lastInitialRef.current = initialPath;
    const norm = normalizeBrowserInput(initialPath);
    const t = makeTab(norm);
    setTabs((prev) => [...prev, t]);
    setActiveTabId(t.id);
    setUrlInput(norm);
    if (norm.startsWith('http') && t.readerMode) {
      void fetchReaderHtml(t.id, norm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  const handleBack = () => {
    if (activeTab.historyIdx <= 0) return;
    const idx = activeTab.historyIdx - 1;
    const url = activeTab.history[idx];
    const useReader = shouldPreferReader(url);
    updateTab(activeTab.id, {
      url,
      title: shortTitleForUrl(url),
      historyIdx: idx,
      readerMode: useReader,
      readerHtml: undefined,
      error: undefined,
    });
    setUrlInput(url);
    if (url.startsWith('http') && useReader) {
      void fetchReaderHtml(activeTab.id, url);
    }
  };

  const handleForward = () => {
    if (activeTab.historyIdx >= activeTab.history.length - 1) return;
    const idx = activeTab.historyIdx + 1;
    const url = activeTab.history[idx];
    const useReader = shouldPreferReader(url);
    updateTab(activeTab.id, {
      url,
      title: shortTitleForUrl(url),
      historyIdx: idx,
      readerMode: useReader,
      readerHtml: undefined,
      error: undefined,
    });
    setUrlInput(url);
    if (url.startsWith('http') && useReader) {
      void fetchReaderHtml(activeTab.id, url);
    }
  };

  const handleReload = () => {
    if (activeTab.url.startsWith('http') && activeTab.readerMode) {
      void fetchReaderHtml(activeTab.id, activeTab.url);
    } else {
      updateTab(activeTab.id, { error: undefined });
    }
  };

  const addNewTab = () => {
    const t = makeTab('about:home');
    setTabs((prev) => [...prev, t]);
    setActiveTabId(t.id);
    setUrlInput('about:home');
  };

  const closeTab = (id: string) => {
    setTabs((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = makeTab('about:home');
        setActiveTabId(fresh.id);
        setUrlInput('about:home');
        return [fresh];
      }
      if (activeTabId === id) {
        const next = remaining[remaining.length - 1];
        setActiveTabId(next.id);
        setUrlInput(next.url);
      }
      return remaining;
    });
  };

  const isBookmarked = bookmarks.some((b) => b.url === activeTab.url);
  const toggleBookmark = () => {
    if (activeTab.url === 'about:home') return;
    setBookmarks((prev) =>
      isBookmarked
        ? prev.filter((b) => b.url !== activeTab.url)
        : [{ title: activeTab.title, url: activeTab.url }, ...prev],
    );
  };

  const localFileHtml = useMemo(() => {
    if (!activeTab.url.startsWith('file://')) return null;
    const path = activeTab.url.slice('file://'.length);
    return readFile(vfs, path);
  }, [activeTab.url, vfs]);

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        background: '#1C1B22',
        color: '#FBFBFE',
      }}
    >
      {/* Barra de Abas Firefox */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '5px 8px 0',
          background: '#1C1B22',
          overflowX: 'auto',
        }}
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 8px',
                borderRadius: '8px 8px 0 0',
                background: active ? '#2B2A33' : 'transparent',
                borderTop: active ? '2px solid #FF7139' : '2px solid transparent',
                maxWidth: 140,
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTabId(tab.id);
                  setUrlInput(tab.url);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: active ? '#FFFFFF' : '#B5B4C2',
                  fontSize: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  overflow: 'hidden',
                  padding: 0,
                }}
              >
                <Globe size={12} color="#FF7139" style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {tab.title}
                </span>
              </button>
              <button
                type="button"
                onClick={() => closeTab(tab.id)}
                style={{ background: 'transparent', border: 'none', color: '#9CA3AF', cursor: 'pointer', padding: 1 }}
                aria-label="Fechar aba"
              >
                <X size={11} />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={addNewTab}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#FBFBFE',
            cursor: 'pointer',
            padding: '6px 8px',
            flexShrink: 0,
          }}
          title="Nova aba"
        >
          <Plus size={15} />
        </button>
      </div>

      {/* Barra de Endereço e Controles */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          navigateTab(urlInput);
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          padding: '7px 8px',
          background: '#2B2A33',
          borderBottom: '1px solid #42414D',
        }}
      >
        <button
          type="button"
          onClick={handleBack}
          disabled={activeTab.historyIdx <= 0}
          style={{ background: 'transparent', border: 'none', color: activeTab.historyIdx > 0 ? '#fff' : '#6B7280', padding: 4 }}
        >
          <ArrowLeft size={16} />
        </button>
        <button
          type="button"
          onClick={handleForward}
          disabled={activeTab.historyIdx >= activeTab.history.length - 1}
          style={{
            background: 'transparent',
            border: 'none',
            color: activeTab.historyIdx < activeTab.history.length - 1 ? '#fff' : '#6B7280',
            padding: 4,
          }}
        >
          <ArrowRight size={16} />
        </button>
        <button
          type="button"
          onClick={handleReload}
          style={{ background: 'transparent', border: 'none', color: '#fff', padding: 4 }}
        >
          <RotateCw size={15} />
        </button>
        <button
          type="button"
          onClick={() => navigateTab('about:home', false)}
          style={{ background: 'transparent', border: 'none', color: '#fff', padding: 4 }}
          title="Página inicial"
        >
          <Home size={15} />
        </button>

        <input
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder="Pesquisar ou digitar endereço..."
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          style={{
            flex: 1,
            minWidth: 0,
            background: '#1C1B22',
            color: '#FBFBFE',
            border: '1px solid #52525E',
            borderRadius: 999,
            padding: '5px 12px',
            fontSize: 16,
            outline: 'none',
          }}
        />

        {activeTab.url !== 'about:home' && (
          <button
            type="button"
            onClick={toggleBookmark}
            style={{ background: 'transparent', border: 'none', color: isBookmarked ? '#FACC15' : '#9CA3AF', padding: 4 }}
            title="Favoritar página"
          >
            <Star size={15} fill={isBookmarked ? '#FACC15' : 'none'} />
          </button>
        )}
      </form>

      {/* Banner auxiliar para páginas HTTP */}
      {activeTab.url.startsWith('http') && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '4px 10px',
            background: '#23222B',
            borderBottom: '1px solid #3A3944',
            fontSize: 11,
            gap: 8,
          }}
        >
          <span style={{ color: '#B5B4C2' }}>
            {activeTab.loading
              ? 'Carregando via Mozilla Reader (iOS nativo)...'
              : activeTab.readerMode
                ? 'Modo Leitor/Proxy ativo'
                : 'Modo Web Direto (iframe)'}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              onClick={() => {
                const nextReader = !activeTab.readerMode;
                updateTab(activeTab.id, { readerMode: nextReader, error: undefined });
                if (nextReader) {
                  void fetchReaderHtml(activeTab.id, activeTab.url);
                }
              }}
              style={{
                background: activeTab.readerMode ? '#FF7139' : '#3A3944',
                color: '#fff',
                border: 'none',
                borderRadius: 5,
                padding: '3px 7px',
                fontSize: 11,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
              }}
            >
              <BookOpen size={11} /> {activeTab.readerMode ? 'Iframe' : 'Modo Leitor'}
            </button>
            <button
              type="button"
              onClick={() => window.open(activeTab.url, '_blank')}
              style={{
                background: '#3A3944',
                color: '#fff',
                border: 'none',
                borderRadius: 5,
                padding: '3px 7px',
                fontSize: 11,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
              }}
            >
              <ExternalLink size={11} /> Safari
            </button>
          </div>
        </div>
      )}

      {/* Área de Conteúdo */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
        {activeTab.url === 'about:home' ? (
          <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ textAlign: 'center', marginTop: 10 }}>
              <div
                style={{
                  width: 58,
                  height: 58,
                  margin: '0 auto 10px',
                  borderRadius: 16,
                  background: 'linear-gradient(135deg, #FF7139, #9059FF)',
                  display: 'grid',
                  placeItems: 'center',
                  boxShadow: '0 8px 24px rgba(255, 113, 57, 0.35)',
                }}
              >
                <Globe size={30} color="#fff" />
              </div>
              <div style={{ fontSize: 19, fontWeight: 800 }}>Firefox para Ubuntu 26.04</div>
              <div style={{ fontSize: 12, color: '#9CA3AF', marginTop: 2 }}>
                Navegação web, busca DuckDuckGo e visualização de arquivos HTML do sistema
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!homeQuery.trim()) return;
                navigateTab(homeQuery);
                setHomeQuery('');
              }}
              style={{ position: 'relative' }}
            >
              <Search
                size={16}
                color="#9CA3AF"
                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                value={homeQuery}
                onChange={(e) => setHomeQuery(e.target.value)}
                placeholder="Pesquisar na web ou abrir URL..."
                autoCapitalize="off"
                autoCorrect="off"
                style={{
                  width: '100%',
                  background: '#2B2A33',
                  color: '#fff',
                  border: '1px solid #42414D',
                  borderRadius: 12,
                  padding: '10px 14px 10px 38px',
                  fontSize: 16,
                  boxSizing: 'border-box',
                }}
              />
            </form>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#9CA3AF', marginBottom: 8 }}>
                FAVORITOS & ATALHOS UBUNTU
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {bookmarks.map((bm) => (
                  <button
                    key={bm.url}
                    type="button"
                    onClick={() => navigateTab(bm.url)}
                    style={{
                      background: '#2B2A33',
                      border: '1px solid #3A3944',
                      borderRadius: 10,
                      padding: 10,
                      color: '#FBFBFE',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'pointer',
                    }}
                  >
                    <Globe size={18} color="#FF7139" />
                    <span style={{ fontSize: 11.5, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>
                      {bm.title}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {localHtmlFiles.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#9CA3AF', marginBottom: 8 }}>
                  PÁGINAS HTML LOCAIS (/HOME/UBUNTU)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {localHtmlFiles.map((path) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() => navigateTab(`file://${path}`, false)}
                      style={{
                        background: '#2B2A33',
                        border: '1px solid #3A3944',
                        borderRadius: 10,
                        padding: '9px 12px',
                        color: '#FBFBFE',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <FileCode2 size={16} color="#F97316" />
                      <span className="mono" style={{ fontSize: 12.5 }}>{path}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : activeTab.url.startsWith('file://') ? (
          localFileHtml !== null ? (
            <iframe
              title={activeTab.title}
              sandbox="allow-scripts"
              srcDoc={localFileHtml}
              style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
            />
          ) : (
            <div style={{ padding: 20, color: '#FCA5A5', fontSize: 13 }}>
              Arquivo local não encontrado: {activeTab.url}
            </div>
          )
        ) : activeTab.error ? (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ color: '#FCA5A5', fontSize: 13.5, lineHeight: 1.5 }}>{activeTab.error}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => window.open(activeTab.url, '_blank')}
                style={{
                  background: '#FF7139',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '9px 14px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Abrir no Safari
              </button>
              <button
                type="button"
                onClick={() => updateTab(activeTab.id, { readerMode: false, error: undefined })}
                style={{
                  background: '#3A3944',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '9px 14px',
                  cursor: 'pointer',
                }}
              >
                Tentar modo Iframe
              </button>
            </div>
          </div>
        ) : activeTab.readerMode ? (
          <iframe
            title={activeTab.title}
            sandbox="allow-scripts allow-forms allow-same-origin"
            srcDoc={
              activeTab.readerHtml ||
              '<html><body style="background:#1c1b22;color:#fff;font-family:sans-serif;padding:20px">Carregando página...</body></html>'
            }
            style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
          />
        ) : (
          <iframe
            title={activeTab.title}
            src={activeTab.url}
            sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
            style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
          />
        )}
      </div>
    </div>
  );
}
