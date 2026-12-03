import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { ExternalLink, Plus, RefreshCw, Rss, Square, Trash2, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { openUrlNative } from '../os/nativeBrowser';
import { speakText, stopSpeaking } from '../os/nativeSystem';
import { parseRssXml, type RssArticle } from '../os/rssParser';
import { useUbuntu } from '../os/useUbuntuStore';

const STORAGE_KEY = 'ubuntu_rss_v1';

interface RssFeedSource {
  id: string;
  name: string;
  url: string;
  articles: RssArticle[];
  updatedAt?: number;
}

const DEFAULT_FEEDS: RssFeedSource[] = [
  { id: 'f_ubuntu', name: 'Ubuntu Blog', url: 'https://ubuntu.com/blog/feed', articles: [] },
  { id: 'f_phoronix', name: 'Phoronix Linux', url: 'https://www.phoronix.com/rss.php', articles: [] },
  { id: 'f_hn', name: 'Hacker News', url: 'https://hnrss.org/frontpage', articles: [] },
];

function loadFeeds(): RssFeedSource[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return DEFAULT_FEEDS;
    return JSON.parse(raw) as RssFeedSource[];
  } catch {
    return DEFAULT_FEEDS;
  }
}

async function fetchFeedXml(url: string): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url, connectTimeout: 5000, readTimeout: 10000 });
    return typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.text();
}

export function RssApp() {
  const { showToast, guestMode } = useUbuntu();
  const [feeds, setFeeds] = useState<RssFeedSource[]>(loadFeeds);
  const [activeId, setActiveId] = useState<string>(() => feeds[0]?.id || DEFAULT_FEEDS[0].id);
  const [newUrl, setNewUrl] = useState('');
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(feeds));
    } catch {
      // ignore
    }
  }, [feeds, guestMode]);

  useEffect(() => {
    return () => {
      void stopSpeaking();
    };
  }, []);

  const activeFeed = feeds.find((f) => f.id === activeId) || feeds[0];

  const refreshFeed = async (feed: RssFeedSource | undefined) => {
    if (!feed) return;
    setLoading(true);
    try {
      const xml = await fetchFeedXml(feed.url);
      const articles = parseRssXml(xml).slice(0, 25);
      setFeeds((prev) =>
        prev.map((f) => (f.id === feed.id ? { ...f, articles, updatedAt: Date.now() } : f)),
      );
      showToast(`${articles.length} notícias salvas offline!`);
    } catch (err) {
      showToast(err instanceof Error ? `Erro RSS: ${err.message}` : 'Falha ao atualizar feed.');
    } finally {
      setLoading(false);
    }
  };

  const addFeed = (e: React.FormEvent) => {
    e.preventDefault();
    const url = newUrl.trim();
    if (!url) return;
    const item: RssFeedSource = {
      id: `rss_${Date.now().toString(36)}`,
      name: newName.trim() || url.replace(/^https?:\/\//, '').split('/')[0],
      url: /^https?:\/\//i.test(url) ? url : `https://${url}`,
      articles: [],
    };
    setFeeds((prev) => [...prev, item]);
    setActiveId(item.id);
    setNewName('');
    setNewUrl('');
  };

  const toggleSpeak = async (idx: number, article: RssArticle) => {
    if (speakingIdx === idx) {
      await stopSpeaking();
      setSpeakingIdx(null);
    } else {
      setSpeakingIdx(idx);
      await speakText(`${article.title}. ${article.summary}`);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0 }}>
        {feeds.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`yaru-btn ${activeFeed?.id === f.id ? 'primary' : ''}`}
            style={{ padding: '6px 10px', fontSize: 12, flexShrink: 0 }}
            onClick={() => setActiveId(f.id)}
          >
            <Rss size={12} /> {f.name}
          </button>
        ))}
      </div>

      <div className="yaru-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 }}>
        <input className="yaru-input" style={{ width: 120, fontSize: 13 }} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nome do feed" />
        <input className="yaru-input mono" style={{ flex: 1, minWidth: 150, fontSize: 13 }} value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="https://.../feed.xml" autoCapitalize="off" />
        <button type="button" className="yaru-btn" onClick={addFeed}><Plus size={14} /></button>
        {activeFeed && (
          <>
            <button type="button" className="yaru-btn primary" disabled={loading} onClick={() => void refreshFeed(activeFeed)}>
              <RefreshCw size={13} /> {loading ? 'Atualizando...' : 'Atualizar'}
            </button>
            {feeds.length > 1 && (
              <button
                type="button"
                className="yaru-btn"
                onClick={() => {
                  const rest = feeds.filter((x) => x.id !== activeFeed.id);
                  setFeeds(rest);
                  setActiveId(rest[0]?.id || '');
                }}
              >
                <Trash2 size={13} />
              </button>
            )}
          </>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {!activeFeed || activeFeed.articles.length === 0 ? (
          <div className="yaru-card" style={{ fontSize: 13, color: 'var(--yaru-text-dim)' }}>
            Toque em <strong>Atualizar</strong> para baixar e salvar as notícias de <strong>{activeFeed?.name}</strong> para leitura offline.
          </div>
        ) : (
          activeFeed.articles.map((art, idx) => (
            <div key={`${art.link}_${idx}`} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{art.title}</div>
              {art.pubDate && <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)' }}>{art.pubDate}</div>}
              {art.summary && <div style={{ fontSize: 12.5, lineHeight: 1.45, color: '#D1D5DB' }}>{art.summary}</div>}
              <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                {art.link && (
                  <button
                    type="button"
                    className="yaru-btn primary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => void openUrlNative(art.link, art.title)}
                  >
                    <ExternalLink size={12} /> Ler no Browser Pro
                  </button>
                )}
                <button
                  type="button"
                  className={`yaru-btn ${speakingIdx === idx ? 'primary' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => void toggleSpeak(idx, art)}
                >
                  {speakingIdx === idx ? <><Square size={12} /> Parar</> : <><Volume2 size={12} /> Ouvir</>}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
