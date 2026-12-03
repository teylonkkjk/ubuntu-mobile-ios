import { Capacitor, CapacitorHttp } from '@capacitor/core';
import {
  Activity,
  Battery,
  Cpu,
  Keyboard,
  Lock,
  Monitor,
  MousePointer,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Terminal,
  Volume2,
  VolumeX,
  Wifi,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const REMOTE_PC_KEY = 'ubuntu_remote_pc_v1';

interface RemotePcProfile {
  serverUrl: string;
  pin: string;
  macAddress: string;
  wolRelayUrl: string;
  fps: number;
  quality: number;
}

const DEFAULT_PROFILE: RemotePcProfile = {
  serverUrl: 'http://192.168.0.106:8765',
  pin: '',
  macAddress: '',
  wolRelayUrl: '',
  fps: 3,
  quality: 60,
};

function loadProfile(): RemotePcProfile {
  try {
    const raw = localStorage.getItem(REMOTE_PC_KEY);
    if (raw) return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_PROFILE;
}

interface TelemetryInfo {
  hostname: string;
  os: string;
  cpuPercent: number;
  ramPercent: number;
  batteryPercent: number | null;
  charging: boolean;
  mac: string;
  screenW: number;
  screenH: number;
}

async function agentRequest(
  baseUrl: string,
  path: string,
  method: 'GET' | 'POST',
  pin: string,
  data?: unknown,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const fullUrl = `${cleanBase}${path}`;
  const headers: Record<string, string> = {
    'X-Auth-Token': pin.trim(),
  };
  if (method === 'POST') headers['Content-Type'] = 'application/json';

  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      method,
      url: fullUrl,
      headers,
      data,
      connectTimeout: 5000,
      readTimeout: 15000,
    });
    let parsed = res.data;
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch {}
    }
    return { ok: res.status >= 200 && res.status < 300, status: res.status, data: parsed };
  }

  const res = await fetch(fullUrl, {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(data ?? {}) : undefined,
  });
  const txt = await res.text();
  let parsed: unknown = txt;
  try {
    parsed = JSON.parse(txt);
  } catch {}
  return { ok: res.ok, status: res.status, data: parsed };
}

export function RemotePcApp() {
  const [profile, setProfile] = useState<RemotePcProfile>(loadProfile);
  const [tab, setTab] = useState<'screen' | 'power' | 'wol' | 'shell'>('screen');
  const [streaming, setStreaming] = useState(false);
  const [frameSrc, setFrameSrc] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [mouseAction, setMouseAction] = useState<'click' | 'right' | 'double' | 'move'>('click');
  const [typeText, setTypeText] = useState('');
  const [psCmd, setPsCmd] = useState('');
  const [psLogs, setPsLogs] = useState<string[]>([]);
  const [runningPs, setRunningPs] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const fetchingFrameRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(REMOTE_PC_KEY, JSON.stringify(profile));
    } catch {}
  }, [profile]);

  const updateProfile = (patch: Partial<RemotePcProfile>) => {
    setProfile((p) => ({ ...p, ...patch }));
  };

  const testPing = async () => {
    setStatusMsg('Conectando ao notebook...');
    try {
      const res = await agentRequest(profile.serverUrl, '/api/ping', 'GET', profile.pin);
      if (!res.ok) {
        setStatusMsg(`Erro HTTP ${res.status} — confira o PIN e o servidor no notebook.`);
        return;
      }
      const info = res.data as TelemetryInfo;
      setTelemetry(info);
      if (info.mac && !profile.macAddress) {
        updateProfile({ macAddress: info.mac });
      }
      setStatusMsg(`Conectado a ${info.hostname} (${info.screenW}x${info.screenH})`);
    } catch (err) {
      setStatusMsg(`Falha ao conectar: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  useEffect(() => {
    if (!streaming) return;
    let cancelled = false;

    const pullFrame = async () => {
      if (cancelled || fetchingFrameRef.current) return;
      fetchingFrameRef.current = true;
      try {
        const res = await agentRequest(
          profile.serverUrl,
          `/api/screen?format=b64&q=${profile.quality}&w=960`,
          'GET',
          profile.pin,
        );
        if (!cancelled && res.ok && res.data && typeof res.data === 'object') {
          const payload = res.data as { image?: string };
          if (payload.image) {
            setFrameSrc(`data:image/jpeg;base64,${payload.image}`);
          }
        }
      } catch {
        // mantém tentando enquanto streaming ativo
      } finally {
        fetchingFrameRef.current = false;
      }
    };

    void pullFrame();
    const interval = window.setInterval(pullFrame, Math.max(200, Math.round(1000 / profile.fps)));
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [streaming, profile.serverUrl, profile.pin, profile.fps, profile.quality]);

  const handleScreenTap = async (e: React.MouseEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const xRatio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    try {
      await agentRequest(profile.serverUrl, '/api/mouse', 'POST', profile.pin, {
        xRatio,
        yRatio,
        action: mouseAction,
      });
    } catch {}
  };

  const sendScroll = async (scrollDelta: number) => {
    try {
      await agentRequest(profile.serverUrl, '/api/mouse', 'POST', profile.pin, {
        action: 'scroll',
        scrollDelta,
      });
    } catch {}
  };

  const sendKeyAction = async (payload: { text?: string; key?: string; hotkey?: string[] }) => {
    try {
      await agentRequest(profile.serverUrl, '/api/keyboard', 'POST', profile.pin, payload);
    } catch {}
  };

  const sendPowerAction = async (action: string) => {
    setStatusMsg(`Enviando comando '${action}'...`);
    try {
      const res = await agentRequest(profile.serverUrl, '/api/power', 'POST', profile.pin, { action });
      const body = res.data as { message?: string };
      setStatusMsg(body?.message || `Ação ${action} executada.`);
    } catch (err) {
      setStatusMsg(`Erro: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const sendWol = async () => {
    const targetEndpoint = profile.wolRelayUrl.trim() || profile.serverUrl;
    if (!profile.macAddress.trim()) {
      setStatusMsg('Informe o endereço MAC do notebook ou clique em Conectar uma vez com ele ligado.');
      return;
    }
    setStatusMsg(`Enviando Magic Packet (Wake-on-LAN) para ${profile.macAddress}...`);
    try {
      const res = await agentRequest(targetEndpoint, '/api/wol', 'POST', profile.pin, {
        mac: profile.macAddress.trim(),
      });
      const body = res.data as { message?: string };
      setStatusMsg(body?.message || 'Magic Packet WoL enviado!');
    } catch (err) {
      setStatusMsg(`Erro ao enviar WoL: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const runRemotePs = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = psCmd.trim();
    if (!cmd || runningPs) return;
    setRunningPs(true);
    setPsCmd('');
    try {
      const res = await agentRequest(profile.serverUrl, '/api/exec', 'POST', profile.pin, { cmd });
      const body = res.data as { stdout?: string; stderr?: string; exitCode?: number };
      const out = [body.stdout, body.stderr ? `[stderr]\n${body.stderr}` : ''].filter(Boolean).join('\n');
      setPsLogs((prev) => [...prev, `PS> ${cmd}`, out || `(exit ${body.exitCode ?? 0})`]);
    } catch (err) {
      setPsLogs((prev) => [
        ...prev,
        `PS> ${cmd}`,
        `Erro: ${err instanceof Error ? err.message : String(err)}`,
      ]);
    } finally {
      setRunningPs(false);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 8 }}>
      {/* Config rápida conexão */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="yaru-input mono"
            value={profile.serverUrl}
            onChange={(e) => updateProfile({ serverUrl: e.target.value })}
            placeholder="http://192.168.0.106:8765"
            autoCapitalize="off"
            style={{ flex: 2, fontSize: 16 }}
          />
          <input
            className="yaru-input mono"
            value={profile.pin}
            onChange={(e) => updateProfile({ pin: e.target.value })}
            placeholder="PIN"
            type="password"
            style={{ flex: 1, fontSize: 16 }}
          />
          <button type="button" className="yaru-btn primary" onClick={testPing}>
            <Wifi size={14} />
          </button>
        </div>

        {statusMsg && (
          <div style={{ fontSize: 11.5, color: '#93C5FD' }}>{statusMsg}</div>
        )}
      </div>

      {/* Abas */}
      <div style={{ display: 'flex', gap: 5, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'screen' as const, label: 'Tela & Mouse', icon: Monitor },
          { id: 'power' as const, label: 'Energia', icon: Power },
          { id: 'wol' as const, label: 'Ligar PC', icon: Zap },
          { id: 'shell' as const, label: 'PowerShell', icon: Terminal },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`yaru-btn ${tab === t.id ? 'primary' : ''}`}
            style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }}
            onClick={() => setTab(t.id)}
          >
            <t.icon size={13} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'screen' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, gap: 6 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`yaru-btn ${streaming ? '' : 'primary'}`}
              style={{ fontSize: 12 }}
              onClick={() => setStreaming((s) => !s)}
            >
              {streaming ? <Pause size={13} /> : <Play size={13} />}
              {streaming ? 'Pausar Tela' : 'Iniciar Tela ao Vivo'}
            </button>

            {(['click', 'right', 'double', 'move'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`yaru-btn ${mouseAction === m ? 'primary' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => setMouseAction(m)}
              >
                <MousePointer size={11} />
                {m === 'click' ? 'Clique' : m === 'right' ? 'Dir.' : m === 'double' ? 'Duplo' : 'Mover'}
              </button>
            ))}

            <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => void sendScroll(320)}>
              Scroll ↑
            </button>
            <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => void sendScroll(-320)}>
              Scroll ↓
            </button>
          </div>

          <div
            style={{
              flex: 1,
              minHeight: 160,
              background: '#09090B',
              borderRadius: 10,
              border: '1px solid var(--yaru-border)',
              display: 'grid',
              placeItems: 'center',
              overflow: 'hidden',
            }}
          >
            {frameSrc ? (
              <img
                ref={imgRef}
                src={frameSrc}
                alt="Tela do Notebook"
                onClick={handleScreenTap}
                style={{ width: '100%', height: '100%', objectFit: 'contain', cursor: 'crosshair' }}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 16, fontSize: 12.5, color: '#9CA3AF', lineHeight: 1.5 }}>
                Abra <strong>Iniciar-Controle-Notebook.bat</strong> no seu notebook, digite o IP/PIN acima e toque em{' '}
                <strong>Iniciar Tela ao Vivo</strong>.
              </div>
            )}
          </div>

          {/* Teclado remoto */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!typeText) return;
              void sendKeyAction({ text: typeText });
              setTypeText('');
            }}
            style={{ display: 'flex', gap: 5 }}
          >
            <input
              className="yaru-input"
              value={typeText}
              onChange={(e) => setTypeText(e.target.value)}
              placeholder="Digitar texto no notebook..."
              style={{ flex: 1, fontSize: 16 }}
            />
            <button type="submit" className="yaru-btn primary">
              <Keyboard size={14} /> Enviar
            </button>
          </form>

          <div style={{ display: 'flex', gap: 5, overflowX: 'auto', flexShrink: 0 }}>
            {[
              { label: 'Enter', payload: { key: 'enter' } },
              { label: 'Back', payload: { key: 'backspace' } },
              { label: 'Esc', payload: { key: 'esc' } },
              { label: 'Win', payload: { key: 'win' } },
              { label: 'Alt+Tab', payload: { hotkey: ['alt', 'tab'] } },
              { label: 'Ctrl+C', payload: { hotkey: ['ctrl', 'c'] } },
              { label: 'Ctrl+V', payload: { hotkey: ['ctrl', 'v'] } },
            ].map((k) => (
              <button
                key={k.label}
                type="button"
                className="yaru-btn mono"
                style={{ padding: '4px 8px', fontSize: 11.5, flexShrink: 0 }}
                onClick={() => void sendKeyAction(k.payload)}
              >
                {k.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'power' && (
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {telemetry && (
            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong>{telemetry.hostname} ({telemetry.os})</strong>
              <div style={{ display: 'flex', gap: 12, fontSize: 12.5 }}>
                <span><Cpu size={13} style={{ verticalAlign: 'middle' }} /> CPU: {telemetry.cpuPercent}%</span>
                <span><Activity size={13} style={{ verticalAlign: 'middle' }} /> RAM: {telemetry.ramPercent}%</span>
                {telemetry.batteryPercent !== null && (
                  <span><Battery size={13} style={{ verticalAlign: 'middle' }} /> Bateria: {telemetry.batteryPercent}%</span>
                )}
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button type="button" className="yaru-btn" onClick={() => void sendPowerAction('lock')}>
              <Lock size={14} /> Bloquear Tela
            </button>
            <button type="button" className="yaru-btn" onClick={() => void sendPowerAction('sleep')}>
              Suspender (Sleep)
            </button>
            <button type="button" className="yaru-btn" onClick={() => void sendPowerAction('restart')}>
              <RotateCcw size={14} /> Reiniciar PC
            </button>
            <button type="button" className="yaru-btn" style={{ borderColor: '#EF4444', color: '#FCA5A5' }} onClick={() => void sendPowerAction('shutdown')}>
              <Power size={14} /> Desligar PC
            </button>
            <button type="button" className="yaru-btn" style={{ gridColumn: 'span 2' }} onClick={() => void sendPowerAction('cancel_shutdown')}>
              Cancelar Desligamento / Reinício Agendado
            </button>
          </div>

          <div className="yaru-card" style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="yaru-btn" style={{ flex: 1 }} onClick={() => void sendKeyAction({ key: 'volumedown' })}>
              <Volume2 size={14} /> Vol -
            </button>
            <button type="button" className="yaru-btn" style={{ flex: 1 }} onClick={() => void sendKeyAction({ key: 'volumemute' })}>
              <VolumeX size={14} /> Mudo
            </button>
            <button type="button" className="yaru-btn" style={{ flex: 1 }} onClick={() => void sendKeyAction({ key: 'volumeup' })}>
              <Volume2 size={14} /> Vol +
            </button>
          </div>
        </div>
      )}

      {tab === 'wol' && (
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Zap size={16} color="#FBBF24" /> Ligar Notebook Desligado (Wake-on-LAN)
            </strong>
            <input
              className="yaru-input mono"
              value={profile.macAddress}
              onChange={(e) => updateProfile({ macAddress: e.target.value })}
              placeholder="MAC do Notebook (ex: A4:BB:6D:11:22:33)"
              style={{ fontSize: 16 }}
            />
            <input
              className="yaru-input mono"
              value={profile.wolRelayUrl}
              onChange={(e) => updateProfile({ wolRelayUrl: e.target.value })}
              placeholder="Relay LAN opcional (ex: http://roteador-ou-pi:8765)"
              style={{ fontSize: 16 }}
            />
            <button type="button" className="yaru-btn primary" onClick={sendWol}>
              <RefreshCw size={14} /> Enviar Magic Packet WoL
            </button>
          </div>

          <div className="yaru-card" style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--yaru-text-dim)' }}>
            <strong style={{ color: 'var(--yaru-text)' }}>Como ligar um notebook desligado de qualquer lugar do mundo:</strong>
            <div>
              <strong>1) Via Wake-on-LAN (cabo Ethernet):</strong> Ative <em>Wake on LAN</em> na BIOS do notebook, deixe-o no cabo de rede e use um dispositivo ligado na rede (roteador OpenWrt/Raspberry Pi/outro PC) como Relay.
            </div>
            <div style={{ marginTop: 6 }}>
              <strong>2) Truque 100% confiável no Wi-Fi (Tomada Inteligente):</strong> Ative na BIOS a opção <em>"Restore on AC Power Loss -&gt; Power On"</em> (ou <em>Wake on AC</em>), conecte o carregador em uma <strong>Tomada Inteligente Wi-Fi</strong> (Tuya/Alexa) e coloque <code>Iniciar-Controle-Notebook.bat</code> na inicialização do Windows. Ao ligar a tomada pelo celular fora de casa, o notebook liga sozinho e já conecta!
            </div>
            <div style={{ marginTop: 6 }}>
              <strong>3) Acesso remoto fora de casa (4G/5G):</strong> Instale o <strong>Tailscale</strong> no notebook e no iPhone e coloque o IP Tailscale do notebook (ex: <code>http://100.x.x.x:8765</code>) aqui em cima.
            </div>
          </div>
        </div>
      )}

      {tab === 'shell' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#0F172A', borderRadius: 12, padding: 10, minHeight: 0 }}>
          <div className="mono" style={{ flex: 1, overflowY: 'auto', fontSize: 12, color: '#E2E8F0', whiteSpace: 'pre-wrap' }}>
            {psLogs.length ? psLogs.join('\n') : 'PowerShell remoto conectado ao notebook Windows.'}
          </div>
          <form onSubmit={runRemotePs} style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <input
              value={psCmd}
              onChange={(e) => setPsCmd(e.target.value)}
              placeholder="Comando PowerShell (ex: Get-Process | Select -First 5)"
              autoCapitalize="off"
              style={{
                flex: 1,
                background: '#1E293B',
                color: '#fff',
                border: '1px solid #334155',
                borderRadius: 6,
                padding: '6px 8px',
                fontSize: 16,
              }}
            />
            <button type="submit" className="yaru-btn primary" disabled={runningPs}>
              <Play size={13} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
