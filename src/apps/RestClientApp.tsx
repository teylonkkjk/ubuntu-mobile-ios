import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Clock, Send, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

const REST_HISTORY_KEY = 'ubuntu_rest_history_v1';

interface RestHistoryItem {
  id: string;
  method: string;
  url: string;
  status: number;
  ms: number;
}

function loadHistory(): RestHistoryItem[] {
  try {
    const raw = localStorage.getItem(REST_HISTORY_KEY);
    if (raw) return JSON.parse(raw) as RestHistoryItem[];
  } catch {}
  return [];
}

export function RestClientApp() {
  const [method, setMethod] = useState<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>('GET');
  const [url, setUrl] = useState('https://api.github.com/repos/ubuntu/microk8s');
  const [headersRaw, setHeadersRaw] = useState('Accept: application/json');
  const [bodyRaw, setBodyRaw] = useState('{\n  "ok": true\n}');
  const [sending, setSending] = useState(false);

  const [respStatus, setRespStatus] = useState<number | null>(null);
  const [respMs, setRespMs] = useState<number | null>(null);
  const [respBody, setRespBody] = useState<string>('');
  const [history, setHistory] = useState<RestHistoryItem[]>(loadHistory);

  useEffect(() => {
    try {
      localStorage.setItem(REST_HISTORY_KEY, JSON.stringify(history.slice(0, 15)));
    } catch {}
  }, [history]);

  const parseHeaders = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const line of headersRaw.split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
      }
    }
    return out;
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const targetUrl = url.trim();
    if (!targetUrl || sending) return;
    setSending(true);
    const t0 = performance.now();
    const headers = parseHeaders();
    const hasBody = method !== 'GET' && method !== 'DELETE' && bodyRaw.trim().length > 0;
    if (hasBody && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json';
    }

    try {
      let status = 200;
      let text = '';

      if (Capacitor.isNativePlatform()) {
        let data: unknown = undefined;
        if (hasBody) {
          try {
            data = JSON.parse(bodyRaw);
          } catch {
            data = bodyRaw;
          }
        }
        const res = await CapacitorHttp.request({
          method,
          url: targetUrl,
          headers,
          data,
          connectTimeout: 10000,
          readTimeout: 25000,
        });
        status = res.status;
        text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data, null, 2);
      } else {
        const res = await fetch(targetUrl, {
          method,
          headers,
          body: hasBody ? bodyRaw : undefined,
        });
        status = res.status;
        const rawText = await res.text();
        try {
          text = JSON.stringify(JSON.parse(rawText), null, 2);
        } catch {
          text = rawText;
        }
      }

      const ms = Math.max(1, Math.round(performance.now() - t0));
      setRespStatus(status);
      setRespMs(ms);
      setRespBody(text);
      setHistory((prev) => [{ id: `${Date.now()}`, method, url: targetUrl, status, ms }, ...prev.slice(0, 14)]);
    } catch (err) {
      const ms = Math.max(1, Math.round(performance.now() - t0));
      setRespStatus(0);
      setRespMs(ms);
      setRespBody(`Erro na requisição: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSending(false);
    }
  };

  const statusColor =
    respStatus === null
      ? '#9CA3AF'
      : respStatus >= 200 && respStatus < 300
        ? '#4ADE80'
        : respStatus >= 300 && respStatus < 500
          ? '#FBBF24'
          : '#FCA5A5';

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 8 }}>
      <form onSubmit={handleSend} style={{ display: 'flex', gap: 6 }}>
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as typeof method)}
          className="yaru-input mono"
          style={{ width: 92, fontSize: 16, fontWeight: 700 }}
        >
          {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const).map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          className="yaru-input mono"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://api.exemplo.com/dados"
          autoCapitalize="off"
          style={{ flex: 1, fontSize: 16 }}
        />
        <button type="submit" className="yaru-btn primary" disabled={sending}>
          <Send size={14} /> {sending ? '...' : 'Enviar'}
        </button>
      </form>

      <div style={{ display: 'grid', gridTemplateColumns: method === 'GET' || method === 'DELETE' ? '1fr' : '1fr 1fr', gap: 8 }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', marginBottom: 3 }}>Headers (Chave: Valor)</div>
          <textarea
            className="yaru-input mono"
            rows={2}
            value={headersRaw}
            onChange={(e) => setHeadersRaw(e.target.value)}
            style={{ width: '100%', fontSize: 16, resize: 'none' }}
          />
        </div>
        {method !== 'GET' && method !== 'DELETE' && (
          <div>
            <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', marginBottom: 3 }}>Body (JSON / Texto)</div>
            <textarea
              className="yaru-input mono"
              rows={2}
              value={bodyRaw}
              onChange={(e) => setBodyRaw(e.target.value)}
              style={{ width: '100%', fontSize: 16, resize: 'none' }}
            />
          </div>
        )}
      </div>

      {/* Histórico rápido */}
      {history.length > 0 && (
        <div style={{ display: 'flex', gap: 5, overflowX: 'auto', flexShrink: 0, alignItems: 'center' }}>
          <Clock size={12} color="var(--yaru-text-dim)" />
          {history.slice(0, 6).map((h) => (
            <button
              key={h.id}
              type="button"
              className="yaru-btn mono"
              style={{ padding: '3px 7px', fontSize: 11, flexShrink: 0 }}
              onClick={() => {
                setMethod(h.method as typeof method);
                setUrl(h.url);
              }}
            >
              {h.method} {h.status || 'ERR'}
            </button>
          ))}
          <button type="button" className="yaru-btn" style={{ padding: 4 }} onClick={() => setHistory([])}>
            <Trash2 size={11} color="#EF4444" />
          </button>
        </div>
      )}

      {/* Resposta */}
      <div className="yaru-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 8, gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
          <span>
            Status:{' '}
            <strong className="mono" style={{ color: statusColor }}>
              {respStatus === null ? 'Aguardando' : respStatus || 'Erro de Rede'}
            </strong>
          </span>
          {respMs !== null && (
            <span className="mono" style={{ color: 'var(--yaru-text-dim)' }}>
              {respMs} ms • {respBody.length} bytes
            </span>
          )}
        </div>
        <pre
          className="mono"
          style={{
            flex: 1,
            margin: 0,
            overflow: 'auto',
            background: '#18181F',
            color: '#E5E7EB',
            padding: 10,
            borderRadius: 8,
            fontSize: 12,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {respBody || 'Digite uma URL e clique em Enviar para inspecionar a resposta.'}
        </pre>
      </div>
    </div>
  );
}
