import { Cpu, HardDrive, Info, Laptop, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ISO_DATA } from '../os/vfs';
import { useUbuntu } from '../os/useUbuntuStore';

type GrubEntryId = 'ubuntu-desktop' | 'ubuntu-installer' | 'ubuntu-tty' | 'utm-info' | 'ios-return';

interface GrubEntry {
  id: GrubEntryId;
  label: string;
  sub: string;
}

const GRUB_ENTRIES: GrubEntry[] = [
  {
    id: 'ubuntu-desktop',
    label: '*Ubuntu 26.04.1 LTS (Resolute Raccoon) — Desktop GNOME',
    sub: `Kernel ${ISO_DATA.kernelVersion} • Firefox + Yaru ${ISO_DATA.yaruVersion} • 25 Linguagens + VS Code`,
  },
  {
    id: 'ubuntu-installer',
    label: 'Instalar Ubuntu 26.04.1 LTS (Assistente Oficial)',
    sub: 'Configura conta, disco, Firefox, VS Code, compiladores e tema Yaru',
  },
  {
    id: 'ubuntu-tty',
    label: 'Ubuntu 26.04.1 LTS — Modo Terminal Direto (TTY1)',
    sub: 'Inicia direto no Bash 5.3 + Compiladores (gcc, g++, rustc, go, python3)',
  },
  {
    id: 'utm-info',
    label: 'Linux Real Completo no iPhone (VM ARM64 via UTM SE / iSH)',
    sub: 'Guia técnico: Dual Boot de hardware vs Máquina Virtual ARM64 no iOS',
  },
  {
    id: 'ios-return',
    label: 'Apple iOS (Firmware / Sistema Principal do iPhone)',
    sub: 'Sobre alternar entre o iOS e o ambiente Ubuntu no aparelho',
  },
];

export function GrubScreen() {
  const { setStage, setBootTarget } = useUbuntu();
  const [selected, setSelected] = useState<GrubEntryId>('ubuntu-desktop');
  const [countdown, setCountdown] = useState<number | null>(5);
  const [infoModal, setInfoModal] = useState<'utm-info' | 'ios-return' | null>(null);

  useEffect(() => {
    if (countdown === null || infoModal !== null) return;
    if (countdown <= 0) {
      setBootTarget('desktop');
      setStage('booting');
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((c) => (c === null ? null : c - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, infoModal, setBootTarget, setStage]);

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
      setInfoModal(id);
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
        GNU GRUB version 2.12 (Ubuntu 26.04 Mobile Loader)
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

      {infoModal === 'utm-info' && (
        <div
          style={{
            border: '1px solid #3B82F6',
            background: '#0F172A',
            borderRadius: 8,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            fontFamily: 'system-ui, sans-serif',
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#60A5FA' }}>
            <Cpu size={17} /> Dual Boot no iPhone 14 vs VM Linux Real
          </div>
          <p style={{ margin: 0, color: '#E5E7EB' }}>
            <strong>Por que Dual Boot real na inicialização do iPhone não é possível:</strong> o chip Apple A15 do iPhone 14 possui{' '}
            <strong>Secure Boot criptográfico travado pela Apple</strong> — nenhum app (mesmo via Sideloadly) consegue alterar partições de boot ou carregar um kernel Linux bare-metal fora do iOS.
          </p>
          <p style={{ margin: 0, color: '#CBD5E1' }}>
            <strong>Como rodar um Ubuntu/Linux 100% real (com apt nativo) dentro do iOS:</strong>
          </p>
          <ul style={{ margin: 0, paddingLeft: 18, color: '#93C5FD' }}>
            <li>
              <strong>UTM SE (grátis na App Store):</strong> emulador QEMU oficial sem jailbreak; baixe uma imagem <em>Ubuntu Server ARM64</em> e rode o Linux completo em VM.
            </li>
            <li>
              <strong>iSH Shell (grátis na App Store):</strong> terminal Alpine Linux completo em user-mode com <code>apk</code> real no iPhone.
            </li>
          </ul>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button
              type="button"
              onClick={() => bootEntry('ubuntu-desktop')}
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: 6,
                border: 'none',
                background: '#E95420',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Iniciar Ubuntu 26.04 Mobile
            </button>
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              style={{
                padding: '10px 12px',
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

      {infoModal === 'ios-return' && (
        <div
          style={{
            border: '1px solid #10B981',
            background: '#0B1B17',
            borderRadius: 8,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            fontFamily: 'system-ui, sans-serif',
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#34D399' }}>
            <Laptop size={17} /> Apple iOS sempre ativo
          </div>
          <p style={{ margin: 0, color: '#E5E7EB' }}>
            O iOS continua rodando embaixo deste app. Para voltar para a tela inicial do iPhone a qualquer momento, basta{' '}
            <strong>deslizar o dedo de baixo para cima</strong> (barra inicial do iPhone).
          </p>
          <button
            type="button"
            onClick={() => bootEntry('ubuntu-desktop')}
            style={{
              padding: '10px 12px',
              borderRadius: 6,
              border: 'none',
              background: '#10B981',
              color: '#06281E',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Entendi — Iniciar Ubuntu Desktop
          </button>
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
