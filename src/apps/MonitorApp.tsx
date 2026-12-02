import { Activity, Cpu, HardDrive, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { getVfsStats, ISO_DATA } from '../os/vfs';

export function MonitorApp() {
  const { windows, closeWindow, vfs, uptimeSec, installedExtra } = useUbuntu();
  const [cpuHistory, setCpuHistory] = useState<number[]>(() =>
    Array.from({ length: 24 }, () => 12 + Math.round(Math.random() * 14)),
  );
  const [ramPct, setRamPct] = useState(26);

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
  const curCpu = cpuHistory[cpuHistory.length - 1] ?? 15;
  const pts = cpuHistory
    .map((v, idx) => `${(idx / (cpuHistory.length - 1)) * 300},${70 - (v / 100) * 62}`)
    .join(' ');

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="yaru-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
            <Cpu size={16} color="var(--yaru-accent)" /> CPU (ARM64 iOS Host)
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
            <Activity size={13} /> Memória RAM
          </div>
          <div style={{ fontSize: 18, fontWeight: 700, marginTop: 3 }}>
            {((ramPct / 100) * 8).toFixed(1)} / 8.0 GiB
          </div>
        </div>
        <div>
          <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', display: 'flex', alignItems: 'center', gap: 5 }}>
            <HardDrive size={13} /> VFS + SquashFS
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>
            {stats.files} arq • {stats.dirs} pastas
          </div>
        </div>
      </div>

      <div className="yaru-card" style={{ fontSize: 12.5, lineHeight: 1.55 }}>
        <strong>Telemetria Real da ISO Base</strong>
        <div style={{ color: 'var(--yaru-text-dim)', marginTop: 4 }}>
          <div>{ISO_DATA.releaseInfo}</div>
          <div>Kernel ISO: {ISO_DATA.kernelVersion} • GNOME {ISO_DATA.gnomeVersion}</div>
          <div>SquashFS inodes: {ISO_DATA.squashfsInodes.toLocaleString('pt-BR')} • Pacotes: {ISO_DATA.totalPackages + installedExtra.length}</div>
          <div>Uptime sessão: {Math.floor(uptimeSec / 60)}m {uptimeSec % 60}s</div>
        </div>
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
