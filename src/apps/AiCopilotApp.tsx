import { Capacitor, CapacitorHttp } from '@capacitor/core';
import {
  Bot,
  Copy,
  FileCode2,
  FilePlus2,
  Globe,
  Paperclip,
  Play,
  Plus,
  Send,
  Settings,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AI_SYSTEM_PROMPT, parseAiAgentActions } from '../os/aiAgentParser';
import { speakText } from '../os/nativeSystem';
import { executeShellLine } from '../os/shellEngine';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, readFile, writeFile } from '../os/vfs';

const AI_CFG_KEY = 'ubuntu_ai_config_v1';
const AI_CHATS_KEY = 'ubuntu_ai_chats_v2';
const AI_CHATS_VFS_PATH = '/home/ubuntu/.config/ubuntu-ai-chats.json';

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
  cmdOutput?: string;
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMsg[];
}

function makeDefaultSession(): ChatSession {
  return {
    id: `chat_${Date.now().toString(36)}`,
    title: 'Nova Conversa',
    updatedAt: Date.now(),
    messages: [
      {
        id: 'init',
        role: 'assistant',
        text: 'Olá! Sou a IA Agente do Ubuntu 26.04 Mobile. Tenho memória da conversa, posso ler arquivos anexados do seu VFS e criar arquivos, rodar comandos ou instalar web apps em 1 toque. Configure sua chave na engrenagem acima.',
      },
    ],
  };
}

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<{ ok: boolean; status: number; data: unknown }> {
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
  const {
    vfs,
    setVfs,
    cwd,
    setCwd,
    settings,
    installedExtra,
    setInstalledExtra,
    uptimeSec,
    installCustomApp,
    copyToClipboard,
    showToast,
  } = useUbuntu();

  const [cfg, setCfg] = useState<AiConfig>(loadAiConfig);
  const [showCfg, setShowCfg] = useState(!cfg.apiKey && cfg.provider !== 'ollama');
  const [prompt, setPrompt] = useState(initialPrompt || '');
  const [sending, setSending] = useState(false);

  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    try {
      const fromVfs = readFile(vfs, AI_CHATS_VFS_PATH);
      if (fromVfs) {
        const parsed = JSON.parse(fromVfs) as ChatSession[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    try {
      const raw = localStorage.getItem(AI_CHATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatSession[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [makeDefaultSession()];
  });

  const [activeChatId, setActiveChatId] = useState<string>(() => sessions[0]?.id || '');
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachedFilePath, setAttachedFilePath] = useState<string>('');

  const availableFiles = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu')
      .filter((p) => !p.includes('/.config/') && readFile(vfs, p) !== null)
      .slice(0, 40);
  }, [vfs]);

  const activeSession =
    sessions.find((s) => s.id === activeChatId) || sessions[0] || makeDefaultSession();

  useEffect(() => {
    try {
      localStorage.setItem(AI_CFG_KEY, JSON.stringify(cfg));
    } catch {}
  }, [cfg]);

  useEffect(() => {
    const serialized = JSON.stringify(sessions.slice(0, 12));
    try {
      localStorage.setItem(AI_CHATS_KEY, serialized);
    } catch {}
    setVfs((prev) =>
      writeFile(mkdir(prev, '/home/ubuntu/.config', true), AI_CHATS_VFS_PATH, serialized, false),
    );
  }, [sessions, setVfs]);

  const updateActiveMessages = (updater: (msgs: ChatMsg[]) => ChatMsg[], newTitle?: string) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              title: newTitle ?? s.title,
              updatedAt: Date.now(),
              messages: updater(s.messages),
            }
          : s,
      ),
    );
  };

  const createNewChat = () => {
    const fresh = makeDefaultSession();
    setSessions((prev) => [fresh, ...prev].slice(0, 12));
    setActiveChatId(fresh.id);
    showToast('Novo chat criado.');
  };

  const deleteActiveChat = () => {
    if (sessions.length <= 1) {
      const reset = makeDefaultSession();
      setSessions([reset]);
      setActiveChatId(reset.id);
      return;
    }
    const remaining = sessions.filter((s) => s.id !== activeSession.id);
    setSessions(remaining);
    setActiveChatId(remaining[0].id);
  };

  const askAi = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    let fullPrompt = clean;
    if (attachedFilePath) {
      const fileContent = readFile(vfs, attachedFilePath);
      if (fileContent !== null) {
        const snippet = fileContent.slice(0, 12_000);
        fullPrompt = `Arquivo anexado (${attachedFilePath}):\n\`\`\`\n${snippet}\n\`\`\`\n\nPedido:\n${clean}`;
      }
      setAttachedFilePath('');
      setAttachOpen(false);
    }

    const userMsg: ChatMsg = { id: `u_${Date.now()}`, role: 'user', text: fullPrompt };
    const nextTitle =
      activeSession.title === 'Nova Conversa' ? clean.slice(0, 32) : activeSession.title;

    const historyForApi = [...activeSession.messages.filter((m) => m.id !== 'init'), userMsg].slice(-12);

    setPrompt('');
    updateActiveMessages((prev) => [...prev, userMsg], nextTitle);
    setSending(true);

    try {
      let reply = '';
      if (cfg.provider === 'gemini') {
        if (!cfg.apiKey.trim()) {
          throw new Error('Informe sua chave Gemini (Google AI Studio) nas configurações.');
        }
        const model = cfg.model.trim() || 'gemini-2.5-flash';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey.trim())}`;
        const res = await postJson(
          url,
          {},
          {
            systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
            contents: historyForApi.map((m) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.text }],
            })),
          },
        );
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
            messages: [
              { role: 'system', content: AI_SYSTEM_PROMPT },
              ...historyForApi.map((m) => ({ role: m.role, content: m.text })),
            ],
          },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(res.data).slice(0, 180)}`);
        const d = res.data as { choices?: { message?: { content?: string } }[] };
        reply = d.choices?.[0]?.message?.content || 'Sem resposta.';
      } else {
        const url = cfg.endpointUrl.trim() || 'http://192.168.1.100:11434/api/chat';
        const res = await postJson(url, {}, {
          model: cfg.model.trim() || 'llama3.2',
          stream: false,
          messages: [
            { role: 'system', content: AI_SYSTEM_PROMPT },
            ...historyForApi.map((m) => ({ role: m.role, content: m.text })),
          ],
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = res.data as { message?: { content?: string } };
        reply = d.message?.content || 'Sem resposta do Ollama.';
      }

      updateActiveMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: reply },
      ]);
    } catch (err) {
      updateActiveMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text: `Erro: ${err instanceof Error ? err.message : String(err)}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const runAgentCommand = (msgId: string, command: string) => {
    const lines = command
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    let curVfs = vfs;
    let curCwd = cwd;
    let curExtra = installedExtra;
    const outputs: string[] = [];

    for (const line of lines) {
      const res = executeShellLine(line, {
        vfs: curVfs,
        cwd: curCwd,
        userName: settings.userName,
        hostname: settings.hostname,
        history: [],
        installedExtra: curExtra,
        uptimeSec,
      });
      curVfs = res.vfs;
      curCwd = res.cwd;
      curExtra = res.installedExtra;
      outputs.push(`$ ${line}\n${res.output || '(ok)'}`);
    }

    setVfs(curVfs);
    setCwd(curCwd);
    setInstalledExtra(curExtra);
    const outText = outputs.join('\n\n');
    updateActiveMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, cmdOutput: outText } : m)),
    );
    showToast('Comando executado no Ubuntu!');
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
          <Bot size={16} color="var(--yaru-accent)" /> IA Agente ({cfg.provider})
        </strong>
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={createNewChat}>
            <Plus size={12} /> Chat
          </button>
          <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => setShowCfg((v) => !v)}>
            <Settings size={13} />
          </button>
        </div>
      </div>

      {/* Seletor de conversas salvas no VFS */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <select
          className="yaru-input"
          style={{ flex: 1, fontSize: 16, padding: '4px 8px' }}
          value={activeSession.id}
          onChange={(e) => setActiveChatId(e.target.value)}
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} ({s.messages.length} msgs)
            </option>
          ))}
        </select>
        <button
          type="button"
          className="yaru-btn"
          style={{ padding: '5px 8px' }}
          onClick={deleteActiveChat}
          title="Excluir conversa"
        >
          <Trash2 size={13} color="#F87171" />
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
                endpointUrl: p === 'ollama' ? 'http://192.168.1.100:11434/api/chat' : 'https://api.groq.com/openai/v1/chat/completions',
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
          'Crie /home/ubuntu/Projetos/organizar.py em Python',
          'Comando tar/grep no Linux',
          'Crie um web app de painel Kanban em HTML',
        ].map((q) => (
          <button key={q} type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => void askAi(q)}>
            {q}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {activeSession.messages.map((m) => {
          const codeBlock = m.role === 'assistant' ? extractFirstCodeBlock(m.text) : null;
          const actions = m.role === 'assistant' ? parseAiAgentActions(m.text) : [];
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

              {m.cmdOutput && (
                <pre
                  className="mono"
                  style={{
                    marginTop: 8,
                    padding: 8,
                    borderRadius: 8,
                    background: '#09090B',
                    color: '#A7F3D0',
                    fontSize: 11.5,
                    overflowX: 'auto',
                  }}
                >
                  {m.cmdOutput}
                </pre>
              )}

              {m.role === 'assistant' && (
                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="yaru-btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => copyToClipboard(m.text)}>
                    <Copy size={11} /> Copiar
                  </button>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                    onClick={() => void speakText(m.text.replace(/```[\s\S]*?```/g, 'código'))}
                  >
                    <Volume2 size={11} /> Ouvir
                  </button>

                  {actions.map((act, idx) => {
                    if (act.type === 'writeFile') {
                      const parent = act.path.slice(0, act.path.lastIndexOf('/')) || '/';
                      return (
                        <button
                          key={`act_${idx}`}
                          type="button"
                          className="yaru-btn primary"
                          style={{ padding: '3px 8px', fontSize: 11 }}
                          onClick={() => {
                            setVfs((prev) => writeFile(mkdir(prev, parent, true), act.path, act.content, false));
                            showToast(`Arquivo criado: ${act.path}`);
                          }}
                        >
                          <FileCode2 size={11} /> Criar {act.path.split('/').pop()}
                        </button>
                      );
                    }
                    if (act.type === 'runCommand') {
                      return (
                        <button
                          key={`act_${idx}`}
                          type="button"
                          className="yaru-btn primary"
                          style={{ padding: '3px 8px', fontSize: 11 }}
                          onClick={() => runAgentCommand(m.id, act.command)}
                        >
                          <Play size={11} /> Rodar no Ubuntu
                        </button>
                      );
                    }
                    return (
                      <button
                        key={`act_${idx}`}
                        type="button"
                        className="yaru-btn primary"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                        onClick={() => {
                          installCustomApp({
                            name: act.name,
                            description: act.url,
                            category: 'tools',
                            kind: 'url',
                            target: act.url,
                            openMode: 'native',
                            color: '#E95420',
                            emoji: act.emoji || '🌐',
                            pinnedToDock: false,
                          });
                        }}
                      >
                        <Globe size={11} /> Instalar {act.name}
                      </button>
                    );
                  })}

                  {codeBlock && !actions.some((a) => a.type === 'writeFile') && (
                    <button
                      type="button"
                      className="yaru-btn"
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

      {attachOpen && (
        <div className="yaru-card" style={{ display: 'flex', gap: 6, alignItems: 'center', padding: 6 }}>
          <select
            className="yaru-input"
            style={{ flex: 1, fontSize: 16 }}
            value={attachedFilePath}
            onChange={(e) => setAttachedFilePath(e.target.value)}
          >
            <option value="">Escolha um arquivo do Ubuntu...</option>
            {availableFiles.map((fp) => (
              <option key={fp} value={fp}>
                {fp.replace('/home/ubuntu/', '~/')}
              </option>
            ))}
          </select>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askAi(prompt);
        }}
        style={{ display: 'flex', gap: 6 }}
      >
        <button
          type="button"
          className={`yaru-btn ${attachedFilePath ? 'primary' : ''}`}
          style={{ padding: '6px 9px' }}
          onClick={() => setAttachOpen((v) => !v)}
          title="Anexar arquivo do sistema"
        >
          <Paperclip size={14} />
        </button>
        <input
          className="yaru-input"
          style={{ flex: 1, fontSize: 16 }}
          placeholder={attachedFilePath ? `Com ${attachedFilePath.split('/').pop()} anexado...` : 'Pergunte algo ou peça ações no sistema...'}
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
