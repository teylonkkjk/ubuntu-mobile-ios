import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Bot, Copy, FilePlus2, Send, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { mkdir, writeFile } from '../os/vfs';

const AI_CFG_KEY = 'ubuntu_ai_config_v1';

interface AiConfig {
  provider: 'gemini' | 'openai' | 'ollama';
  apiKey: string;
  endpointUrl: string;
  model: string;
}

const DEFAULT_AI_CFG: AiConfig = {
  provider: 'gemini',
  apiKey: '',
  endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
  model: 'gemini-2.5-flash',
};

function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(AI_CFG_KEY);
    if (raw) return { ...DEFAULT_AI_CFG, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_AI_CFG;
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      method: 'POST',
      url,
      headers: { 'Content-Type': 'application/json', ...headers },
      data: body,
      connectTimeout: 8000,
      readTimeout: 30000,
    });
    const parsed = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    return { ok: res.status >= 200 && res.status < 300, status: res.status, data: parsed };
  }
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const txt = await resp.text();
  let parsed: unknown = txt;
  try {
    parsed = JSON.parse(txt);
  } catch {}
  return { ok: resp.ok, status: resp.status, data: parsed };
}

function extractFirstCodeBlock(text: string): { code: string; ext: string } | null {
  const m = text.match(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/);
  if (!m) return null;
  const lang = (m[1] || 'txt').toLowerCase();
  const extMap: Record<string, string> = {
    python: 'py',
    py: 'py',
    javascript: 'js',
    js: 'js',
    typescript: 'ts',
    ts: 'ts',
    html: 'html',
    bash: 'sh',
    sh: 'sh',
    cpp: 'cpp',
    c: 'c',
    sql: 'sql',
  };
  return { code: m[2].trimEnd(), ext: extMap[lang] || 'txt' };
}

export function AiCopilotApp({ initialPrompt }: { initialPrompt?: string }) {
  const { setVfs, copyToClipboard, showToast } = useUbuntu();
  const [cfg, setCfg] = useState<AiConfig>(loadAiConfig);
  const [showCfg, setShowCfg] = useState(!cfg.apiKey && cfg.provider !== 'ollama');
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'init',
      role: 'assistant',
      text: 'Olá! Sou a IA do Ubuntu Mobile. Configure sua chave gratuita (Gemini / Groq) ou conecte ao Ollama local do seu notebook tocando na engrenagem acima.',
    },
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(AI_CFG_KEY, JSON.stringify(cfg));
    } catch {}
  }, [cfg]);

  const askAi = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;
    setPrompt('');
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: clean }]);
    setSending(true);

    try {
      let reply = '';
      if (cfg.provider === 'gemini') {
        if (!cfg.apiKey.trim()) {
          throw new Error('Informe sua chave Gemini (Google AI Studio) nas configurações.');
        }
        const model = cfg.model.trim() || 'gemini-2.5-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
        const res = await postJson(url, {}, {
          contents: [{ parts: [{ text: `Responda em português de forma prática para Ubuntu/Linux Mobile:\n\n${clean}` }] }],
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(res.data).slice(0, 180)}`);
        const d = res.data as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        reply = d.candidates?.[0]?.content?.parts?.[0]?.text || 'Sem resposta do modelo.';
      } else if (cfg.provider === 'openai') {
        if (!cfg.apiKey.trim()) {
          throw new Error('Informe sua API Key (OpenAI/Groq) nas configurações.');
        }
        const res = await postJson(
          cfg.endpointUrl.trim() || 'https://api.openai.com/v1/chat/completions',
          { Authorization: `Bearer ${cfg.apiKey.trim()}` },
          {
            model: cfg.model.trim() || 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: clean }],
          },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(res.data).slice(0, 180)}`);
        const d = res.data as { choices?: { message?: { content?: string } }[] };
        reply = d.choices?.[0]?.message?.content || 'Sem resposta.';
      } else {
        const url = cfg.endpointUrl.trim() || 'http://192.168.0.106:11434/api/chat';
        const res = await postJson(url, {}, {
          model: cfg.model.trim() || 'llama3.2',
          stream: false,
          messages: [{ role: 'user', content: clean }],
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = res.data as { message?: { content?: string } };
        reply = d.message?.content || 'Sem resposta do Ollama.';
      }

      setMessages((prev) => [...prev, { id: `a_${Date.now()}`, role: 'assistant', text: reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { id: `e_${Date.now()}`, role: 'assistant', text: `Erro: ${err instanceof Error ? err.message : String(err)}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
          <Bot size={16} color="var(--yaru-accent)" /> Assistente IA Ubuntu ({cfg.provider})
        </strong>
        <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => setShowCfg((v) => !v)}>
          <Settings size={13} /> Config
        </button>
      </div>

      {showCfg && (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <select
            className="yaru-input"
            style={{ fontSize: 16 }}
            value={cfg.provider}
            onChange={(e) => {
              const p = e.target.value as AiConfig['provider'];
              setCfg((c) => ({
                ...c,
                provider: p,
                model: p === 'gemini' ? 'gemini-2.5-flash' : p === 'ollama' ? 'llama3.2' : 'llama-3.3-70b-versatile',
                endpointUrl: p === 'ollama' ? 'http://192.168.0.106:11434/api/chat' : 'https://api.groq.com/openai/v1/chat/completions',
              }));
            }}
          >
            <option value="gemini">Google Gemini (Chave gratuita AI Studio)</option>
            <option value="openai">Groq / OpenAI compatível</option>
            <option value="ollama">Ollama Local (no Notebook)</option>
          </select>

          {cfg.provider !== 'ollama' && (
            <input
              type="password"
              className="yaru-input"
              style={{ fontSize: 16 }}
              placeholder="Cole sua API Key..."
              value={cfg.apiKey}
              onChange={(e) => setCfg((c) => ({ ...c, apiKey: e.target.value }))}
            />
          )}

          {cfg.provider !== 'gemini' && (
            <input
              className="yaru-input mono"
              style={{ fontSize: 16 }}
              placeholder="Endpoint URL"
              value={cfg.endpointUrl}
              onChange={(e) => setCfg((c) => ({ ...c, endpointUrl: e.target.value }))}
              autoCapitalize="off"
            />
          )}

          <input
            className="yaru-input mono"
            style={{ fontSize: 16 }}
            placeholder="Modelo (ex: gemini-2.5-flash)"
            value={cfg.model}
            onChange={(e) => setCfg((c) => ({ ...c, model: e.target.value }))}
            autoCapitalize="off"
          />
        </div>
      )}

      <div style={{ display: 'flex', gap: 5, overflowX: 'auto', flexShrink: 0 }}>
        {[
          'Script Python para organizar arquivos',
          'Comando tar/grep no Linux',
          'Página HTML responsiva moderna',
        ].map((q) => (
          <button key={q} type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => void askAi(q)}>
            {q}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.map((m) => {
          const codeBlock = m.role === 'assistant' ? extractFirstCodeBlock(m.text) : null;
          return (
            <div
              key={m.id}
              className="yaru-card"
              style={{
                background: m.role === 'user' ? 'rgba(233,84,32,0.16)' : 'var(--yaru-surface)',
                borderColor: m.role === 'user' ? 'var(--yaru-accent)' : 'var(--yaru-border)',
                whiteSpace: 'pre-wrap',
                fontSize: 12.5,
                lineHeight: 1.45,
              }}
            >
              <div>{m.text}</div>
              {m.role === 'assistant' && (
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button type="button" className="yaru-btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => copyToClipboard(m.text)}>
                    <Copy size={11} /> Copiar
                  </button>
                  {codeBlock && (
                    <button
                      type="button"
                      className="yaru-btn primary"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={() => {
                        const dest = `/home/ubuntu/Projetos/ia_codigo_${Date.now().toString(36)}.${codeBlock.ext}`;
                        setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Projetos', true), dest, codeBlock.code, false));
                        showToast(`Código salvo em ${dest}`);
                      }}
                    >
                      <FilePlus2 size={11} /> Salvar .{codeBlock.ext}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askAi(prompt);
        }}
        style={{ display: 'flex', gap: 6 }}
      >
        <input
          className="yaru-input"
          style={{ flex: 1, fontSize: 16 }}
          placeholder="Pergunte algo ou peça um código..."
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <button type="submit" className="yaru-btn primary" disabled={sending}>
          <Send size={14} />
        </button>
      </form>
    </div>
  );
}
