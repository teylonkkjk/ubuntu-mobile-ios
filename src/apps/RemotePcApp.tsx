import { Capacitor, CapacitorHttp } from '@capacitor/core';
import {
  Activity,
  ArrowUp,
  Battery,
  Clipboard,
  Cpu,
  Download,
  FileText,
  Folder,
  FolderOpen,
  Hand,
  Keyboard,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  MousePointer,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Terminal,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeAdaptiveStreamProfile } from '../os/remoteAdaptive';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, readFile, writeFile } from '../os/vfs';

const REMOTE_PC_KEY = 'ubuntu_remote_pc_v1';

interface RemotePcProfile {
  serverUrl: string;
  pin: string;
  macAddress: string;
  wolRelayUrl: string;
  fps: number;
  quality: number;
  autoAdaptive?: boolean;
}

const DEFAULT_PROFILE: RemotePcProfile = {
  serverUrl: 'http://192.168.1.100:8765',
  pin: '',
  macAddress: '',
  wolRelayUrl: '',
  fps: 3,
  quality: 60,
  autoAdaptive: true,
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

interface RemoteFileItem {
  name: string;
  isDir: boolean;
  size: number;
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
      readTimeout: 20000,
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

function base64ToTextOrDataUrl(name: string, b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const lower = name.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|pdf|mp3|wav|mp4)$/i.test(lower)) {
    const mime = lower.endsWith('.png')
      ? 'image/png'
      : lower.endsWith('.pdf')
        ? 'application/pdf'
        : /\.(jpe?g)$/i.test(lower)
          ? 'image/jpeg'
          : 'application/octet-stream';
    return `data:${mime};base64,${b64}`;
  }
  return new TextDecoder().decode(bytes);
}

function contentToBase64(raw: string): string {
  if (raw.startsWith('data:')) {
    const idx = raw.indexOf(',');
    if (idx >= 0) return raw.slice(idx + 1);
  }
  const bytes = new TextEncoder().encode(raw);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function RemotePcApp() {
  const { vfs, setVfs, showToast, copyToClipboard, clipboardHistory } = useUbuntu();
  const [profile, setProfile] = useState<RemotePcProfile>(loadProfile);
  const [tab, setTab] = useState<'screen' | 'trackpad' | 'files' | 'power' | 'wol' | 'shell'>('screen');
  const [streaming, setStreaming] = useState(false);
  const [frameSrc, setFrameSrc] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [pairCode, setPairCode] = useState('');
  const [screenZoom, setScreenZoom] = useState<1 | 1.5 | 2>(1);
  const [fullScreen, setFullScreen] = useState(false);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [streamLabel, setStreamLabel] = useState<string>('');
  const [showMediaKeys, setShowMediaKeys] = useState(false);

  const [mouseAction, setMouseAction] = useState<'click' | 'right' | 'double' | 'move'>('click');
  const [typeText, setTypeText] = useState('');
  const [psCmd, setPsCmd] = useState('');
  const [psLogs, setPsLogs] = useState<string[]>([]);
  const [runningPs, setRunningPs] = useState(false);

  // Trackpad & Clipboard
  const [clipText, setClipText] = useState('');
  const lastTouchRef = useRef<{ x: number; y: number; sentAt: number } | null>(null);

  // Arquivos PC <-> Ubuntu
  const [pcPath, setPcPath] = useState('');
  const [pcParent, setPcParent] = useState('');
  const [pcItems, setPcItems] = useState<RemoteFileItem[]>([]);
  const [localUploadPath, setLocalUploadPath] = useState('');

  const imgRef = useRef<HTMLImageElement | null>(null);
  const fetchingFrameRef = useRef(false);

  const localFiles = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu').filter((p) => readFile(vfs, p) !== null);
  }, [vfs]);

  useEffect(() => {
    try {
      localStorage.setItem(REMOTE_PC_KEY, JSON.stringify(profile));
    } catch {}
  }, [profile]);

  const updateProfile = (patch: Partial<RemotePcProfile>) => {
    setProfile((p) => ({ ...p, ...patch }));
  };

  const applyPairCode = () => {
    const parts = pairCode.trim().split('|');
    if (parts.length >= 2) {
      updateProfile({
        serverUrl: parts[0].trim(),
        pin: parts[1].trim(),
        ...(parts[2] ? { macAddress: parts[2].trim() } : {}),
      });
      setPairCode('');
      setStatusMsg('Código de pareamento aplicado! Toque no ícone Wi-Fi para testar.');
    }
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
      const t0 = performance.now();
      try {
        const res = await agentRequest(profile.serverUrl, `/api/screen?format=b64&q=${profile.quality}&w=960`, 'GET', profile.pin);
        if (!cancelled && res.ok && res.data && typeof res.data === 'object') {
          const payload = res.data as { image?: string };
          if (payload.image) setFrameSrc(`data:image/jpeg;base64,${payload.image}`);
          const ms = Math.max(1, Math.round(performance.now() - t0));
          setLastLatencyMs(ms);
          if (profile.autoAdaptive !== false) {
            const next = computeAdaptiveStreamProfile(ms, profile.fps, profile.quality);
            setStreamLabel(next.label);
            if (next.fps !== profile.fps || next.quality !== profile.quality) {
              setProfile((prev) =>
                prev.fps === next.fps && prev.quality === next.quality
                  ? prev
                  : { ...prev, fps: next.fps, quality: next.quality },
              );
            }
          }
        }
      } catch {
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
  }, [streaming, profile.serverUrl, profile.pin, profile.fps, profile.quality, profile.autoAdaptive]);

  const handleScreenTap = async (e: React.MouseEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const xRatio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    try {
      await agentRequest(profile.serverUrl, '/api/mouse', 'POST', profile.pin, { xRatio, yRatio, action: mouseAction });
    } catch {}
  };

  const sendMouseDirect = async (payload: Record<string, unknown>) => {
    try {
      await agentRequest(profile.serverUrl, '/api/mouse', 'POST', profile.pin, payload);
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
      const res = await agentRequest(targetEndpoint, '/api/wol', 'POST', profile.pin, { mac: profile.macAddress.trim() });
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
      setPsLogs((prev) => [...prev, `PS> ${cmd}`, `Erro: ${err instanceof Error ? err.message : String(err)}`]);
    } finally {
      setRunningPs(false);
    }
  };

  const fetchPcFiles = async (dirPath = pcPath) => {
    try {
      const qs = dirPath ? `?path=${encodeURIComponent(dirPath)}` : '';
      const res = await agentRequest(profile.serverUrl, `/api/files${qs}`, 'GET', profile.pin);
      if (!res.ok) {
        setStatusMsg('Falha ao listar arquivos do notebook.');
        return;
      }
      const data = res.data as { path: string; parent: string; items: RemoteFileItem[] };
      setPcPath(data.path);
      setPcParent(data.parent);
      setPcItems(data.items || []);
    } catch (err) {
      setStatusMsg(`Erro ao listar PC: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const downloadPcFileToUbuntu = async (fileName: string) => {
    const sep = pcPath.includes('\\') ? '\\' : '/';
    const full = pcPath.endsWith(sep) ? `${pcPath}${fileName}` : `${pcPath}${sep}${fileName}`;
    setStatusMsg(`Baixando ${fileName} para /home/ubuntu/Downloads...`);
    try {
      const res = await agentRequest(profile.serverUrl, `/api/files/download?path=${encodeURIComponent(full)}`, 'GET', profile.pin);
      if (!res.ok) {
        setStatusMsg('Erro ao baixar arquivo do PC.');
        return;
      }
      const payload = res.data as { name: string; contentBase64: string };
      const content = base64ToTextOrDataUrl(payload.name, payload.contentBase64);
      const dest = `/home/ubuntu/Downloads/${payload.name}`;
      setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Downloads', true), dest, content, false));
      setStatusMsg(`Salvo em ${dest}`);
      showToast(`Arquivo do PC salvo em Downloads/${payload.name}`);
    } catch (err) {
      setStatusMsg(`Erro ao baixar: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const uploadUbuntuFileToPc = async () => {
    const srcPath = localUploadPath || localFiles[0];
    if (!srcPath) return;
    const raw = readFile(vfs, srcPath);
    if (raw === null) return;
    const filename = srcPath.split('/').pop() || 'arquivo.txt';
    setStatusMsg(`Enviando ${filename} para o notebook...`);
    try {
      const res = await agentRequest(profile.serverUrl, '/api/files/upload', 'POST', profile.pin, {
        filename,
        contentBase64: contentToBase64(raw),
      });
      const body = res.data as { savedPath?: string };
      setStatusMsg(`Enviado para ${body.savedPath || 'Desktop\\Recebidos-Ubuntu'}`);
      showToast(`Enviado ${filename} ao notebook!`);
    } catch (err) {
      setStatusMsg(`Erro ao enviar: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 8 }}>
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="yaru-input mono"
            value={profile.serverUrl}
            onChange={(e) => updateProfile({ serverUrl: e.target.value })}
            placeholder="http://192.168.1.100:8765"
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

        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="yaru-input mono"
            value={pairCode}
            onChange={(e) => setPairCode(e.target.value)}
            placeholder="Colar código pareamento (url|pin|mac)..."
            autoCapitalize="off"
            style={{ flex: 1, fontSize: 16, padding: '5px 8px' }}
          />
          <button type="button" className="yaru-btn" style={{ padding: '5px 9px', fontSize: 11.5 }} onClick={applyPairCode}>
            Parear
          </button>
        </div>

        {statusMsg && <div style={{ fontSize: 11.5, color: '#93C5FD' }}>{statusMsg}</div>}
      </div>

      <div style={{ display: 'flex', gap: 5, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'screen' as const, label: 'Tela', icon: Monitor },
          { id: 'trackpad' as const, label: 'Trackpad', icon: Hand },
          { id: 'files' as const, label: 'Arquivos PC', icon: FolderOpen },
          { id: 'power' as const, label: 'Energia', icon: Power },
          { id: 'wol' as const, label: 'Ligar PC', icon: Zap },
          { id: 'shell' as const, label: 'PowerShell', icon: Terminal },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`yaru-btn ${tab === t.id ? 'primary' : ''}`}
            style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }}
            onClick={() => {
              setTab(t.id);
              if (t.id === 'files' && pcItems.length === 0) void fetchPcFiles('');
            }}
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

            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={() => setScreenZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}
              title="Zoom na tela"
            >
              <ZoomIn size={11} /> {Math.round(screenZoom * 100)}%
            </button>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 8px', fontSize: 11 }}
              onClick={() => setFullScreen(true)}
              title="Abrir em Tela Cheia"
            >
              <Maximize2 size={11} /> Cheia
            </button>
          </div>

          <div style={{ display: 'flex', gap: 5, alignItems: 'center', overflowX: 'auto', flexShrink: 0 }}>
            <span style={{ fontSize: 11, color: 'var(--yaru-text-dim)' }}>Rede:</span>
            <button
              type="button"
              className={`yaru-btn ${profile.autoAdaptive !== false ? 'primary' : ''}`}
              style={{ padding: '3px 7px', fontSize: 10.5, flexShrink: 0 }}
              onClick={() => updateProfile({ autoAdaptive: !(profile.autoAdaptive !== false) })}
            >
              Auto 4G/5G
            </button>
            <button
              type="button"
              className={`yaru-btn ${profile.autoAdaptive === false && profile.fps === 2 ? 'primary' : ''}`}
              style={{ padding: '3px 7px', fontSize: 10.5, flexShrink: 0 }}
              onClick={() => updateProfile({ autoAdaptive: false, fps: 2, quality: 40 })}
            >
              4G Econômico
            </button>
            <button
              type="button"
              className={`yaru-btn ${profile.autoAdaptive === false && profile.fps === 3 ? 'primary' : ''}`}
              style={{ padding: '3px 7px', fontSize: 10.5, flexShrink: 0 }}
              onClick={() => updateProfile({ autoAdaptive: false, fps: 3, quality: 60 })}
            >
              Balanceado
            </button>
            <button
              type="button"
              className={`yaru-btn ${profile.autoAdaptive === false && profile.fps >= 5 ? 'primary' : ''}`}
              style={{ padding: '3px 7px', fontSize: 10.5, flexShrink: 0 }}
              onClick={() => updateProfile({ autoAdaptive: false, fps: 5, quality: 82 })}
            >
              Wi-Fi HD
            </button>
            {lastLatencyMs !== null && (
              <span className="mono" style={{ fontSize: 10.5, color: '#4ADE80', marginLeft: 'auto', flexShrink: 0 }}>
                {lastLatencyMs}ms • {profile.fps}fps {streamLabel ? `(${streamLabel})` : ''}
              </span>
            )}
          </div>

          <div
            style={{
              flex: 1,
              minHeight: 160,
              background: '#09090B',
              borderRadius: 10,
              border: '1px solid var(--yaru-border)',
              display: frameSrc && screenZoom > 1 ? 'block' : 'grid',
              placeItems: frameSrc && screenZoom > 1 ? undefined : 'center',
              overflow: 'auto',
            }}
          >
            {frameSrc ? (
              <img
                ref={imgRef}
                src={frameSrc}
                alt="Tela do Notebook"
                onClick={handleScreenTap}
                style={{
                  width: `${screenZoom * 100}%`,
                  height: screenZoom === 1 ? '100%' : 'auto',
                  objectFit: 'contain',
                  cursor: 'crosshair',
                  display: 'block',
                }}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 16, fontSize: 12.5, color: '#9CA3AF', lineHeight: 1.5 }}>
                Abra <strong>Iniciar-Controle-Notebook.bat</strong> no notebook, cole o código ou IP/PIN e toque em <strong>Iniciar Tela ao Vivo</strong>.
              </div>
            )}
          </div>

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
              { label: 'Win+D', payload: { hotkey: ['win', 'd'] } },
              { label: 'Win+E', payload: { hotkey: ['win', 'e'] } },
              { label: 'Alt+Tab', payload: { hotkey: ['alt', 'tab'] } },
              { label: 'Alt+F4', payload: { hotkey: ['alt', 'f4'] } },
              { label: 'Ctrl+Shift+Esc', payload: { hotkey: ['ctrl', 'shift', 'esc'] } },
              { label: 'Ctrl+C', payload: { hotkey: ['ctrl', 'c'] } },
              { label: 'Ctrl+V', payload: { hotkey: ['ctrl', 'v'] } },
              { label: 'Print', payload: { key: 'printscreen' } },
              { label: 'F2', payload: { key: 'f2' } },
              { label: 'F5', payload: { key: 'f5' } },
              { label: 'F11', payload: { key: 'f11' } },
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
            <button
              type="button"
              className={`yaru-btn ${showMediaKeys ? 'primary' : ''}`}
              style={{ padding: '4px 8px', fontSize: 11.5, flexShrink: 0 }}
              onClick={() => setShowMediaKeys((v) => !v)}
            >
              Setas / Mídia / F1–F12
            </button>
          </div>

          {showMediaKeys && (
            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: 7 }}>
              <div style={{ display: 'flex', gap: 4, overflowX: 'auto' }}>
                {[
                  { label: '↑', key: 'up' },
                  { label: '↓', key: 'down' },
                  { label: '←', key: 'left' },
                  { label: '→', key: 'right' },
                  { label: 'Home', key: 'home' },
                  { label: 'End', key: 'end' },
                  { label: 'PgUp', key: 'pageup' },
                  { label: 'PgDn', key: 'pagedown' },
                ].map((k) => (
                  <button
                    key={k.key}
                    type="button"
                    className="yaru-btn mono"
                    style={{ padding: '3px 7px', fontSize: 11, flexShrink: 0 }}
                    onClick={() => void sendKeyAction({ key: k.key })}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 4, overflowX: 'auto' }}>
                {[
                  { label: '⏮', key: 'prevtrack' },
                  { label: '⏯', key: 'playpause' },
                  { label: '⏭', key: 'nexttrack' },
                  { label: 'Vol-', key: 'volumedown' },
                  { label: 'Mudo', key: 'volumemute' },
                  { label: 'Vol+', key: 'volumeup' },
                ].map((k) => (
                  <button
                    key={k.key}
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '3px 7px', fontSize: 11, flexShrink: 0 }}
                    onClick={() => void sendKeyAction({ key: k.key })}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 4, overflowX: 'auto' }}>
                {Array.from({ length: 12 }, (_, i) => `f${i + 1}`).map((fk) => (
                  <button
                    key={fk}
                    type="button"
                    className="yaru-btn mono"
                    style={{ padding: '3px 7px', fontSize: 11, flexShrink: 0 }}
                    onClick={() => void sendKeyAction({ key: fk })}
                  >
                    {fk.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'trackpad' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
          <div
            onTouchStart={(e) => {
              const t = e.touches[0];
              lastTouchRef.current = { x: t.clientX, y: t.clientY, sentAt: Date.now() };
            }}
            onTouchMove={(e) => {
              const t = e.touches[0];
              const prev = lastTouchRef.current;
              if (!prev) return;
              const now = Date.now();
              if (now - prev.sentAt < 45) return;
              const dx = Math.round((t.clientX - prev.x) * 2.2);
              const dy = Math.round((t.clientY - prev.y) * 2.2);
              lastTouchRef.current = { x: t.clientX, y: t.clientY, sentAt: now };
              if (dx !== 0 || dy !== 0) void sendMouseDirect({ action: 'move_rel', dx, dy });
            }}
            style={{
              flex: 1,
              minHeight: 170,
              borderRadius: 14,
              background: 'linear-gradient(135deg, #1E293B, #0F172A)',
              border: '1px solid #334155',
              display: 'grid',
              placeItems: 'center',
              color: '#94A3B8',
              fontSize: 13,
              textAlign: 'center',
              touchAction: 'none',
            }}
          >
            Arraste o dedo aqui para mover o cursor no Windows
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
            <button type="button" className="yaru-btn primary" onClick={() => void sendMouseDirect({ action: 'click_current' })}>Esq.</button>
            <button type="button" className="yaru-btn" onClick={() => void sendMouseDirect({ action: 'double_current' })}>Duplo</button>
            <button type="button" className="yaru-btn" onClick={() => void sendMouseDirect({ action: 'right_current' })}>Dir.</button>
            <div style={{ display: 'flex', gap: 4 }}>
              <button type="button" className="yaru-btn" style={{ flex: 1, padding: '6px 4px' }} onClick={() => void sendMouseDirect({ action: 'scroll', scrollDelta: 280 })}>↑</button>
              <button type="button" className="yaru-btn" style={{ flex: 1, padding: '6px 4px' }} onClick={() => void sendMouseDirect({ action: 'scroll', scrollDelta: -280 })}>↓</button>
            </div>
          </div>

          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <strong style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Clipboard size={13} /> Clipboard Sincronizado (PC ↔ Ubuntu)
            </strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="yaru-input"
                style={{ flex: 1, fontSize: 16 }}
                placeholder="Texto para copiar/colar no PC..."
                value={clipText}
                onChange={(e) => setClipText(e.target.value)}
              />
              <button
                type="button"
                className="yaru-btn"
                onClick={async () => {
                  const res = await agentRequest(profile.serverUrl, '/api/clipboard', 'GET', profile.pin);
                  const txt = (res.data as { text?: string })?.text || '';
                  setClipText(txt);
                  if (txt) copyToClipboard(txt);
                }}
              >
                Puxar
              </button>
              <button
                type="button"
                className="yaru-btn primary"
                onClick={async () => {
                  await agentRequest(profile.serverUrl, '/api/clipboard', 'POST', profile.pin, { text: clipText });
                  showToast('Enviado para o Ctrl+C do PC!');
                }}
              >
                Enviar
              </button>
            </div>
            {clipboardHistory[0] && (
              <button
                type="button"
                className="yaru-btn"
                style={{ fontSize: 11.5 }}
                onClick={async () => {
                  const txt = clipboardHistory[0];
                  setClipText(txt);
                  await agentRequest(profile.serverUrl, '/api/clipboard', 'POST', profile.pin, { text: txt });
                  await sendKeyAction({ hotkey: ['ctrl', 'v'] });
                  showToast('Clipboard do Ubuntu colado no PC!');
                }}
              >
                <Clipboard size={12} /> Colar Clipboard do Ubuntu no PC
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'files' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
          <div className="yaru-card" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select
              className="yaru-input"
              style={{ flex: 1, fontSize: 16 }}
              value={localUploadPath || localFiles[0] || ''}
              onChange={(e) => setLocalUploadPath(e.target.value)}
            >
              {localFiles.map((fp) => (
                <option key={fp} value={fp}>{fp.replace('/home/ubuntu/', '~/')}</option>
              ))}
            </select>
            <button type="button" className="yaru-btn primary" onClick={() => void uploadUbuntuFileToPc()}>
              <Upload size={13} /> Enviar ao PC
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button type="button" className="yaru-btn" style={{ padding: '5px 8px' }} onClick={() => void fetchPcFiles(pcParent)}>
              <ArrowUp size={13} />
            </button>
            <div className="mono" style={{ flex: 1, fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {pcPath || 'Desktop do Notebook'}
            </div>
            <button type="button" className="yaru-btn" style={{ padding: '5px 8px' }} onClick={() => void fetchPcFiles(pcPath)}>
              <RefreshCw size={13} />
            </button>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
            {pcItems.map((it) => (
              <div key={it.name} className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px' }}>
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1, cursor: it.isDir ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (!it.isDir) return;
                    const sep = pcPath.includes('\\') ? '\\' : '/';
                    const next = pcPath.endsWith(sep) ? `${pcPath}${it.name}` : `${pcPath}${sep}${it.name}`;
                    void fetchPcFiles(next);
                  }}
                >
                  {it.isDir ? <Folder size={16} color="#F59E0B" /> : <FileText size={16} color="#38BDF8" />}
                  <span style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.name}</span>
                </div>
                {!it.isDir && (
                  <button type="button" className="yaru-btn primary" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => void downloadPcFileToUbuntu(it.name)}>
                    <Download size={12} /> Baixar
                  </button>
                )}
              </div>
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
              <strong>1) Acesso 4G/5G com 1 clique:</strong> Clique em <strong>Ativar Acesso 4G/5G (Cloudflare Tunnel)</strong> no app do notebook e cole o código de pareamento aqui!
            </div>
            <div style={{ marginTop: 6 }}>
              <strong>2) Truque 100% confiável no Wi-Fi (Tomada Inteligente):</strong> Ative na BIOS <em>"Restore on AC Power Loss -&gt; Power On"</em>, ligue o carregador numa <strong>Tomada Inteligente Wi-Fi</strong> e coloque <code>Iniciar-Controle-Notebook.bat</code> na inicialização do Windows.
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

      {fullScreen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 95,
            background: '#000',
            display: 'flex',
            flexDirection: 'column',
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          <div style={{ display: 'flex', gap: 6, padding: '6px 10px', background: '#111827', alignItems: 'center', overflowX: 'auto' }}>
            <button type="button" className="yaru-btn primary" style={{ padding: '4px 9px', fontSize: 11.5, flexShrink: 0 }} onClick={() => setFullScreen(false)}>
              <Minimize2 size={13} /> Sair
            </button>
            <button type="button" className="yaru-btn" style={{ padding: '4px 9px', fontSize: 11.5, flexShrink: 0 }} onClick={() => setScreenZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 1))}>
              <ZoomIn size={13} /> {Math.round(screenZoom * 100)}%
            </button>
            <button type="button" className={`yaru-btn ${mouseAction === 'click' ? 'primary' : ''}`} style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => setMouseAction('click')}>Esq</button>
            <button type="button" className={`yaru-btn ${mouseAction === 'right' ? 'primary' : ''}`} style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => setMouseAction('right')}>Dir</button>
            <button type="button" className={`yaru-btn ${mouseAction === 'double' ? 'primary' : ''}`} style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => setMouseAction('double')}>2x</button>
            <button type="button" className="yaru-btn mono" style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => void sendKeyAction({ key: 'enter' })}>Enter</button>
            <button type="button" className="yaru-btn mono" style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => void sendKeyAction({ key: 'esc' })}>Esc</button>
            <button type="button" className="yaru-btn mono" style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => void sendKeyAction({ hotkey: ['alt', 'tab'] })}>Alt+Tab</button>
            <button type="button" className="yaru-btn mono" style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }} onClick={() => void sendKeyAction({ hotkey: ['ctrl', 'v'] })}>Ctrl+V</button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!typeText) return;
                void sendKeyAction({ text: typeText });
                setTypeText('');
              }}
              style={{ display: 'flex', gap: 4, minWidth: 160 }}
            >
              <input
                className="yaru-input"
                value={typeText}
                onChange={(e) => setTypeText(e.target.value)}
                placeholder="Digitar..."
                style={{ width: 120, padding: '3px 6px', fontSize: 16 }}
              />
              <button type="submit" className="yaru-btn primary" style={{ padding: '4px 8px' }}>
                <Keyboard size={12} />
              </button>
            </form>
          </div>
          <div style={{ flex: 1, overflow: 'auto', display: screenZoom > 1 ? 'block' : 'grid', placeItems: screenZoom > 1 ? undefined : 'center' }}>
            {frameSrc ? (
              <img
                ref={imgRef}
                src={frameSrc}
                alt="Tela Cheia Notebook"
                onClick={handleScreenTap}
                style={{ width: `${screenZoom * 100}%`, height: screenZoom === 1 ? '100%' : 'auto', objectFit: 'contain', display: 'block' }}
              />
            ) : (
              <div style={{ color: '#9CA3AF', fontSize: 13 }}>Inicie a tela ao vivo para visualizar aqui.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
