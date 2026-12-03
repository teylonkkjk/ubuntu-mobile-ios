import { Capacitor, CapacitorHttp } from '@capacitor/core';
import {
  Activity,
  ExternalLink,
  HelpCircle,
  Play,
  Plus,
  Server,
  Terminal as TerminalIcon,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { openUrlNative } from '../os/nativeBrowser';

const SSH_PROFILES_KEY = 'ubuntu_ssh_profiles_v1';

interface SshProfile {
  id: string;
  name: string;
  host: string;
  user: string;
  port: string;
  mode: 'http-bridge' | 'ttyd-web';
  endpointUrl: string;
  token: string;
}

const DEFAULT_PROFILES: SshProfile[] = [
  {
    id: 'local-ttyd',
    name: 'Meu Ubuntu PC / WSL2 (ttyd)',
    host: '192.168.1.10',
    user: 'ubuntu',
    port: '7681',
    mode: 'ttyd-web',
    endpointUrl: 'http://192.168.1.10:7681',
    token: '',
  },
];

function loadProfiles(): SshProfile[] {
  try {
    const raw = localStorage.getItem(SSH_PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SshProfile[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_PROFILES;
}

export function SshApp({ initialPath }: { initialPath?: string }) {
  const [profiles, setProfiles] = useState<SshProfile[]>(loadProfiles);
  const [selectedId, setSelectedId] = useState<string>(() => profiles[0].id);
  const [showGuide, setShowGuide] = useState(false);

  const [pingResult, setPingResult] = useState<string | null>(null);
  const [cmdInput, setCmdInput] = useState('');
  const [sessionLogs, setSessionLogs] = useState<string[]>([]);
  const [runningCmd, setRunningCmd] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SSH_PROFILES_KEY, JSON.stringify(profiles));
    } catch {}
  }, [profiles]);

  useEffect(() => {
    if (!initialPath) return;
    const atIdx = initialPath.indexOf('@');
    const user = atIdx >= 0 ? initialPath.slice(0, atIdx) : 'ubuntu';
    const host = (atIdx >= 0 ? initialPath.slice(atIdx + 1) : initialPath).split(':')[0];
    if (!host) return;
    const id = `ssh_${Date.now()}`;
    const created: SshProfile = {
      id,
      name: `${user}@${host}`,
      host,
      user,
      port: '7681',
      mode: 'ttyd-web',
      endpointUrl: `http://${host}:7681`,
      token: '',
    };
    setProfiles((prev) => [created, ...prev]);
    setSelectedId(id);
  }, [initialPath]);

  const active = profiles.find((p) => p.id === selectedId) ?? profiles[0];

  const updateActive = (patch: Partial<SshProfile>) => {
    setProfiles((prev) => prev.map((p) => (p.id === active.id ? { ...p, ...patch } : p)));
  };

  const testHostLatency = async () => {
    const targetUrl = active.endpointUrl.trim() || `http://${active.host}:${active.port}`;
    setPingResult(`Testando conexão com ${targetUrl}...`);
    const t0 = performance.now();
    try {
      let status = 200;
      if (Capacitor.isNativePlatform()) {
        const res = await CapacitorHttp.get({ url: targetUrl, connectTimeout: 6000, readTimeout: 6000 });
        status = res.status;
      } else {
        const res = await fetch(targetUrl);
        status = res.status;
      }
      const ms = Math.max(1, Math.round(performance.now() - t0));
      setPingResult(`Conectado a ${targetUrl} — HTTP ${status} (${ms} ms)`);
    } catch (err) {
      setPingResult(
        `Sem resposta de ${targetUrl}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  const executeBridgeCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = cmdInput.trim();
    if (!cmd || runningCmd) return;
    setRunningCmd(true);
    setCmdInput('');
    const target = active.endpointUrl.trim() || `http://${active.host}:${active.port}/exec`;

    try {
      let outText = '';
      if (Capacitor.isNativePlatform()) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (active.token.trim()) headers.Authorization = `Bearer ${active.token.trim()}`;
        const res = await CapacitorHttp.post({
          url: target,
          headers,
          data: { cmd, user: active.user },
          connectTimeout: 8000,
          readTimeout: 20000,
        });
        outText = typeof res.data === 'string' ? res.data : JSON.stringify(res.data, null, 2);
      } else {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (active.token.trim()) headers.Authorization = `Bearer ${active.token.trim()}`;
        const res = await fetch(target, {
          method: 'POST',
          headers,
          body: JSON.stringify({ cmd, user: active.user }),
        });
        outText = await res.text();
      }
      setSessionLogs((prev) => [...prev, `${active.user}@${active.host}:~$ ${cmd}`, outText]);
    } catch (err) {
      setSessionLogs((prev) => [
        ...prev,
        `${active.user}@${active.host}:~$ ${cmd}`,
        `[Erro de conexão] ${err instanceof Error ? err.message : String(err)}`,
      ]);
    } finally {
      setRunningCmd(false);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 8 }}>
      {/* Perfis Salvos */}
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0, alignItems: 'center' }}>
        <button
          type="button"
          className="yaru-btn primary"
          style={{ padding: '5px 8px', fontSize: 12, flexShrink: 0 }}
          onClick={() => {
            const id = `ssh_${Date.now()}`;
            setProfiles((prev) => [
              ...prev,
              {
                id,
                name: 'Novo Servidor Linux',
                host: '192.168.1.20',
                user: 'ubuntu',
                port: '7681',
                mode: 'ttyd-web',
                endpointUrl: 'http://192.168.1.20:7681',
                token: '',
              },
            ]);
            setSelectedId(id);
          }}
        >
          <Plus size={13} /> Novo
        </button>

        {profiles.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`yaru-btn ${p.id === active.id ? 'primary' : ''}`}
            style={{ padding: '5px 9px', fontSize: 12, flexShrink: 0 }}
            onClick={() => setSelectedId(p.id)}
          >
            <Server size={12} /> {p.name}
          </button>
        ))}

        <button
          type="button"
          className="yaru-btn"
          style={{ padding: '5px 8px', fontSize: 12, flexShrink: 0 }}
          onClick={() => setShowGuide((v) => !v)}
          title="Como conectar"
        >
          <HelpCircle size={13} /> Ajuda
        </button>
      </div>

      {showGuide && (
        <div className="yaru-card" style={{ fontSize: 12, lineHeight: 1.5, border: '1px solid #3B82F6' }}>
          <strong>Como conectar a um Ubuntu/Linux real (PC, VPS ou Raspberry Pi):</strong>
          <div>
            1. No seu Linux, instale e rode <code>ttyd -p 7681 bash</code> (ou <code>sudo apt install ttyd</code>).
          </div>
          <div>
            2. Digite o IP + porta abaixo (ex: <code>http://192.168.1.10:7681</code>) no modo <strong>Web Terminal (ttyd)</strong>.
          </div>
          <div>
            3. Você terá o terminal root/usuário real do Linux com <code>apt</code>, <code>docker</code>, <code>git</code> e tudo aberto direto no Ubuntu Mobile.
          </div>
        </div>
      )}

      {/* Formulário do Servidor */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="yaru-input"
            value={active.name}
            onChange={(e) => updateActive({ name: e.target.value })}
            placeholder="Nome do perfil"
            style={{ fontSize: 16 }}
          />
          {profiles.length > 1 && (
            <button
              type="button"
              className="yaru-btn"
              onClick={() => {
                const rem = profiles.filter((p) => p.id !== active.id);
                setProfiles(rem);
                setSelectedId(rem[0].id);
              }}
            >
              <Trash2 size={13} color="#EF4444" />
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <input
            className="yaru-input mono"
            value={active.user}
            onChange={(e) => updateActive({ user: e.target.value })}
            placeholder="Usuário (ex: ubuntu)"
            autoCapitalize="off"
            style={{ fontSize: 16 }}
          />
          <input
            className="yaru-input mono"
            value={active.host}
            onChange={(e) => updateActive({ host: e.target.value })}
            placeholder="IP / Host"
            autoCapitalize="off"
            style={{ fontSize: 16 }}
          />
        </div>

        <input
          className="yaru-input mono"
          value={active.endpointUrl}
          onChange={(e) => updateActive({ endpointUrl: e.target.value })}
          placeholder="URL do terminal ttyd ou HTTP Bridge (http://ip:7681)"
          autoCapitalize="off"
          style={{ fontSize: 16 }}
        />

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`yaru-btn ${active.mode === 'ttyd-web' ? 'primary' : ''}`}
            style={{ flex: 1, fontSize: 11.5 }}
            onClick={() => updateActive({ mode: 'ttyd-web' })}
          >
            Web Terminal (ttyd)
          </button>
          <button
            type="button"
            className={`yaru-btn ${active.mode === 'http-bridge' ? 'primary' : ''}`}
            style={{ flex: 1, fontSize: 11.5 }}
            onClick={() => updateActive({ mode: 'http-bridge' })}
          >
            HTTP Bridge (/exec)
          </button>
          <button type="button" className="yaru-btn" style={{ fontSize: 11.5 }} onClick={testHostLatency}>
            <Activity size={13} /> Ping
          </button>
        </div>

        {pingResult && (
          <div className="mono" style={{ fontSize: 11.5, color: '#93C5FD' }}>
            {pingResult}
          </div>
        )}
      </div>

      {/* Área da Sessão */}
      {active.mode === 'ttyd-web' ? (
        <div className="yaru-card" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minHeight: 160, padding: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="mono" style={{ fontSize: 11.5, color: '#9CA3AF' }}>
              <TerminalIcon size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
              {active.endpointUrl}
            </span>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '3px 8px', fontSize: 11 }}
              onClick={() => void openUrlNative(active.endpointUrl)}
            >
              <ExternalLink size={11} /> Abrir Web
            </button>
          </div>
          <iframe
            title={`SSH ${active.name}`}
            src={active.endpointUrl}
            sandbox="allow-scripts allow-forms allow-same-origin"
            style={{ flex: 1, width: '100%', border: 'none', borderRadius: 8, background: '#09090B' }}
          />
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            background: '#300A24',
            borderRadius: 12,
            padding: 10,
            minHeight: 160,
          }}
        >
          <div className="mono" style={{ flex: 1, overflowY: 'auto', fontSize: 12, color: '#F3F4F6', whiteSpace: 'pre-wrap' }}>
            {sessionLogs.length
              ? sessionLogs.join('\n')
              : `Pronto para enviar comandos via POST JSON para ${active.endpointUrl}`}
          </div>
          <form onSubmit={executeBridgeCommand} style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <input
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              placeholder="Comando Linux remoto (ex: ls -la /)"
              autoCapitalize="off"
              style={{
                flex: 1,
                background: '#200517',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: 6,
                padding: '5px 8px',
                fontSize: 16,
              }}
            />
            <button type="submit" className="yaru-btn primary" disabled={runningCmd}>
              <Play size={13} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
