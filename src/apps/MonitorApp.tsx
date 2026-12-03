import { Activity, Cpu, Flame, HardDrive, Shield, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getHardwareTelemetry, type HardwareTelemetry } from '../os/nativeSystem';
import { loadSystemServices } from '../os/systemServices';
import { useUbuntu } from '../os/useUbuntuStore';
import { getNodeSizeBytes, getVfsStats, ISO_DATA, TRASH_FILES_DIR } from '../os/vfs';

export function MonitorApp() {
  const { windows, closeWindow, vfs, uptimeSec, installedExtra, openApp } = useUbuntu();
  const [cpuHistory, setCpuHistory] = useState<number[]>(() =>
    Array.from({ length: 24 }, () => 12 + Math.round(Math.random() * 14)),
  );
  const [ramPct, setRamPct] = useState(26);
  const [hw, setHw] = useState<HardwareTelemetry | null>(null);

  useEffect(() => {
    let active = true;
    const loadHw = async () => {
      const data = await getHardwareTelemetry();
      if (active) setHw(data);
    };
    void loadHw();
    const hwId = window.setInterval(loadHw, 5000);
    return () => {
      active = false;
      window.clearInterval(hwId);
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const base = 10 + windows.length * 4;
      setCpuHistory((prev) => [
        ...prev.slice(1),
        Math.min(95, base + Math.round(Math.random() * 16)),
      ]);
      setRamPct(Math.min(82, 21 + windows.length * 5 + Math.round(Math.random() * 3)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [windows.length]);

  const stats = getVfsStats(vfs);
  const sysState = loadSystemServices();
  const activeSvcs = sysState.services.filter((s) => s.status === 'active').length;
  const folderSizes = [
    { label: 'Projetos', bytes: getNodeSizeBytes(vfs, '/home/ubuntu/Projetos'), color: '#38BDF8' },
    { label: 'Documentos', bytes: getNodeSizeBytes(vfs, '/home/ubuntu/Documentos'), color: '#22C55E' },
    { label: 'Imagens', bytes: getNodeSizeBytes(vfs, '/home/ubuntu/Imagens'), color: '#A855F7' },
    { label: 'Downloads', bytes: getNodeSizeBytes(vfs, '/home/ubuntu/Downloads'), color: '#F59E0B' },
    { label: 'Lixeira', bytes: getNodeSizeBytes(vfs, TRASH_FILES_DIR), color: '#EF4444' },
  ];
  const maxFolderBytes = Math.max(1, ...folderSizes.map((f) => f.bytes));
  const curCpu = cpuHistory[cpuHistory.length - 1] ?? 15;
  const pts = cpuHistory
    .map((v, idx) => `${(idx / (cpuHistory.length - 1)) * 300},${70 - (v / 100) * 62}`)
    .join(' ');

  const totalRam = hw?.ramTotalGB || 8;
  const thermalColor =
    hw?.thermalState === 'critico'
      ? '#EF4444'
      : hw?.thermalState === 'quente'
        ? '#F97316'
        : hw?.thermalState === 'morno'
          ? '#FBBF24'
          : '#22C55E';

  const usedStoragePct =
    hw && hw.totalStorageGB > 0
      ? Math.min(100, Math.max(2, Math.round(((hw.totalStorageGB - hw.freeStorageGB) / hw.totalStorageGB) * 100)))
      : 35;

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="yaru-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
            <Cpu size={16} color="var(--yaru-accent)" /> CPU ({hw?.processorCount ?? 6} núcleos ARM64)
          </strong>
          <strong className="mono">{curCpu}%</strong>
        </div>
        <svg viewBox="0 0 300 72" style={{ width: '100%', height: 74, background: 'rgba(0,0,0,0.2)', borderRadius: 10 }}>
          <polyline fill="none" stroke="var(--yaru-accent)" strokeWidth="2.5" points={pts} />
        </svg>
      </div>

      <div className="yaru-card" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', display: 'flex', alignItems: 'center', gap: 5 }}>
            <Activity size={13} /> RAM Física Real
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, marginTop: 3 }}>
            {((ramPct / 100) * totalRam).toFixed(1)} / {totalRam.toFixed(1)} GiB
          </div>
        </div>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', display: 'flex', alignItems: 'center', gap: 5 }}>
            <Flame size={13} color={thermalColor} /> Térmico & Energia
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4, color: thermalColor }}>
            {(hw?.thermalState ?? 'normal').toUpperCase()}
            {hw?.lowPowerMode ? ' • Eco' : ''}
          </div>
        </div>
      </div>

      {hw && hw.totalStorageGB > 0 && (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <HardDrive size={14} color="#38BDF8" /> Armazenamento Real do Aparelho
            </strong>
            <span className="mono">{hw.freeStorageGB.toFixed(1)} GB livre / {hw.totalStorageGB.toFixed(0)} GB</span>
          </div>
          <div style={{ height: 7, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <div style={{ width: `${usedStoragePct}%`, height: '100%', background: '#38BDF8' }} />
          </div>
        </div>
      )}

      <div className="yaru-card" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
        <strong>Telemetria do Sistema</strong>
        <div style={{ color: 'var(--yaru-text-dim)', marginTop: 4 }}>
          <div>{ISO_DATA.releaseInfo}</div>
          <div>Kernel Base: {ISO_DATA.kernelVersion} • GNOME {ISO_DATA.gnomeVersion}</div>
          <div>VFS: {stats.files} arquivos • {stats.dirs} pastas • Pacotes: {ISO_DATA.totalPackages + installedExtra.length}</div>
          <div>
            Uptime sessão: {Math.floor(uptimeSec / 60)}m {uptimeSec % 60}s
            {hw ? ` • Uptime aparelho: ${Math.floor(hw.systemUptimeSec / 3600)}h ${Math.floor((hw.systemUptimeSec % 3600) / 60)}m` : ''}
          </div>
        </div>
      </div>

      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 13.5 }}>Uso de Disco por Pasta (`/home/ubuntu`)</strong>
          <span className="mono" style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>
            {(stats.bytes / 1024).toFixed(1)} KB total
          </span>
        </div>
        {folderSizes.map((f) => {
          const pct = Math.max(4, Math.round((f.bytes / maxFolderBytes) * 100));
          return (
            <div key={f.label} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span>{f.label}</span>
                <span className="mono">
                  {f.bytes >= 1024 * 1024
                    ? `${(f.bytes / (1024 * 1024)).toFixed(2)} MB`
                    : `${(f.bytes / 1024).toFixed(1)} KB`}
                </span>
              </div>
              <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: f.color }} />
              </div>
            </div>
          );
        })}
      </div>

      <div
        className="yaru-card"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
      >
        <div>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
            <Shield size={15} color="var(--yaru-accent)" /> Serviços systemd & UFW
          </strong>
          <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)', marginTop: 2 }}>
            {activeSvcs}/{sysState.services.length} serviços ativos • Firewall {sysState.ufwEnabled ? 'Ativo' : 'Desativado'}
          </div>
        </div>
        <button type="button" className="yaru-btn primary" style={{ fontSize: 12 }} onClick={() => openApp('systemd')}>
          Gerenciar
        </button>
      </div>

      <div className="yaru-card">
        <strong style={{ fontSize: 13.5 }}>Processos & Janelas Abertas ({windows.length + 2})</strong>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
            <span className="mono">PID 1 • systemd ({ISO_DATA.systemdVersion})</span>
            <span style={{ color: '#22C55E' }}>Ativo</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
            <span className="mono">PID 214 • gnome-shell ({ISO_DATA.gnomeVersion})</span>
            <span style={{ color: '#22C55E' }}>Ativo</span>
          </div>
          {windows.map((w, idx) => (
            <div
              key={w.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '6px 8px',
                borderRadius: 8,
                background: 'var(--yaru-surface-elevated)',
                fontSize: 12.5,
              }}
            >
              <span className="mono">PID {1010 + idx} • {w.title}</span>
              <button
                type="button"
                className="yaru-btn"
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => closeWindow(w.id)}
              >
                <X size={12} /> Encerrar
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
