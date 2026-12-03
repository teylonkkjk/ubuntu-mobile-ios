import { Cpu, HardDrive, Info, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ISO_DATA } from '../os/vfs';
import { useUbuntu } from '../os/useUbuntuStore';

type GrubEntryId = 'ubuntu-desktop' | 'ubuntu-tty' | 'ubuntu-installer' | 'ubuntu-advanced';

interface GrubEntry {
  id: GrubEntryId;
  label: string;
  sub: string;
}

const GRUB_ENTRIES: GrubEntry[] = [
  {
    id: 'ubuntu-desktop',
    label: '*Ubuntu 26.04.1 LTS (Resolute Raccoon) — GNOME 50.1 Desktop',
    sub: `Kernel ${ISO_DATA.kernelVersion} • Chromium + Yaru ${ISO_DATA.yaruVersion} • 25 Linguagens + VS Code`,
  },
  {
    id: 'ubuntu-tty',
    label: 'Ubuntu 26.04.1 LTS — Modo Terminal Direto (TTY1)',
    sub: 'Inicia direto no Bash 5.3 + Compiladores (gcc, g++, rustc, go, python3)',
  },
  {
    id: 'ubuntu-installer',
    label: 'Instalar / Reconfigurar Ubuntu 26.04.1 LTS (Ubiquity)',
    sub: 'Configura conta, disco, navegador Chromium, VS Code, compiladores e tema Yaru',
  },
  {
    id: 'ubuntu-advanced',
    label: 'Opções Avançadas para Ubuntu 26.04.1 LTS (Kernel / SquashFS)',
    sub: 'Inspecionar manifesto ISO, parâmetros de boot ARM64 e integridade do sistema',
  },
];

export function GrubScreen() {
  const { setStage, setBootTarget } = useUbuntu();
  const [selected, setSelected] = useState<GrubEntryId>('ubuntu-desktop');
  const [countdown, setCountdown] = useState<number | null>(4);
  const [diagOpen, setDiagOpen] = useState(false);

  useEffect(() => {
    if (countdown === null || diagOpen) return;
    if (countdown <= 0) {
      setBootTarget('desktop');
      setStage('booting');
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((c) => (c === null ? null : c - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, diagOpen, setBootTarget, setStage]);

  const bootEntry = (id: GrubEntryId) => {
    setCountdown(null);
    setSelected(id);
    if (id === 'ubuntu-desktop') {
      setBootTarget('desktop');
      setStage('booting');
    } else if (id === 'ubuntu-installer') {
      setBootTarget('installer');
      setStage('booting');
    } else if (id === 'ubuntu-tty') {
      setBootTarget('terminal');
      setStage('booting');
    } else {
      setDiagOpen(true);
    }
  };

  return (
    <div
      className="mono"
      style={{
        width: '100%',
        height: '100%',
        background: '#08090C',
        color: '#E5E7EB',
        padding: 'max(env(safe-area-inset-top), 24px) 16px max(env(safe-area-inset-bottom), 20px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        boxSizing: 'border-box',
      }}
      onClick={() => setCountdown(null)}
    >
      <div style={{ textAlign: 'center', fontSize: 13.5, color: '#D1D5DB', letterSpacing: 0.4 }}>
        GNU GRUB version 2.12 (Ubuntu 26.04.1 LTS Standalone)
      </div>

      <div
        style={{
          border: '1px solid #6B7280',
          padding: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          background: '#0D1017',
          borderRadius: 6,
        }}
      >
        {GRUB_ENTRIES.map((entry) => {
          const active = selected === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => bootEntry(entry.id)}
              style={{
                textAlign: 'left',
                padding: '11px 12px',
                border: active ? '1px solid #F9FAFB' : '1px solid #1F2937',
                borderRadius: 4,
                background: active ? '#E5E7EB' : '#111827',
                color: active ? '#0B0F17' : '#E5E7EB',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{entry.label}</div>
              <div style={{ fontSize: 11, opacity: active ? 0.85 : 0.7 }}>{entry.sub}</div>
            </button>
          );
        })}
      </div>

      {diagOpen && (
        <div
          style={{
            border: '1px solid #E95420',
            background: '#111827',
            borderRadius: 8,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#FB923C' }}>
            <Cpu size={16} /> Diagnóstico de Boot Ubuntu Linux
          </div>
          <div>Distro: {ISO_DATA.releaseInfo}</div>
          <div>Kernel: Linux {ISO_DATA.kernelVersion} aarch64 SMP</div>
          <div>SquashFS: {ISO_DATA.squashfsInodes.toLocaleString('pt-BR')} inodes • {ISO_DATA.totalPackages} pacotes</div>
          <div>systemd: {ISO_DATA.systemdVersion} • Bash: {ISO_DATA.bashVersion}</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button
              type="button"
              onClick={() => bootEntry('ubuntu-desktop')}
              style={{
                flex: 1,
                padding: '9px 12px',
                borderRadius: 6,
                border: 'none',
                background: '#E95420',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Iniciar Sistema Normalmente
            </button>
            <button
              type="button"
              onClick={() => setDiagOpen(false)}
              style={{
                padding: '9px 12px',
                borderRadius: 6,
                border: '1px solid #4B5563',
                background: '#1F2937',
                color: '#fff',
                cursor: 'pointer',
              }}
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      <div style={{ marginTop: 'auto', fontSize: 12, color: '#9CA3AF', lineHeight: 1.5 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <HardDrive size={13} /> Toque em qualquer opção para escolher o modo de inicialização.
        </div>
        {countdown !== null ? (
          <div style={{ color: '#FBBF24', marginTop: 4 }}>
            <Terminal size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
            Sistema padrão iniciará automaticamente em {countdown}s (toque na tela para pausar)...
          </div>
        ) : (
          <div style={{ color: '#60A5FA', marginTop: 4 }}>
            <Info size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 4 }} />
            Contagem pausada. Toque em uma das entradas acima para iniciar.
          </div>
        )}
      </div>
    </div>
  );
}
