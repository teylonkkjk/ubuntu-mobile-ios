import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  HardDrive,
  Keyboard,
  Languages,
  Layers,
  RotateCcw,
  Terminal,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { UbuntuEmblem } from '../components/UbuntuEmblem';
import { useUbuntu, YARU_ACCENTS } from '../os/useUbuntuStore';
import { ISO_DATA } from '../os/vfs';

const COMPILER_PKGS = [
  'build-essential',
  'python3-full',
  'nodejs',
  'golang',
  'rustc',
  'openjdk-22-jdk',
  'sqlite3',
  'php',
  'ruby',
  'lua5.4',
  'swift',
];

const INSTALL_SLIDES = [
  {
    title: 'Ubuntu 26.04.1 LTS Resolute Raccoon',
    body: `Construído a partir da ISO oficial (${ISO_DATA.sourceIso}, ${ISO_DATA.isoSizeMB} MB) com ${ISO_DATA.squashfsInodes.toLocaleString('pt-BR')} inodes e ${ISO_DATA.totalPackages} pacotes reais.`,
  },
  {
    title: 'Navegação Web com Mozilla Firefox',
    body: 'Abas múltiplas, favoritos, busca integrada DuckDuckGo, Modo Leitor nativo no iOS e visualização de arquivos HTML locais em /home/ubuntu.',
  },
  {
    title: 'VS Code + 25 Linguagens Prontas',
    body: 'Programe e compile código real em Python, C, C++, Rust, Go, Java, C#, JS, TS, PHP, Ruby, Lua, SQL e Swift com entrada stdin e saída no terminal.',
  },
  {
    title: 'GNOME 50.1 + Tema Yaru Touch',
    body: 'Shell multitarefa, barra superior GNOME com calendário, atalhos rápidos, gerenciador de arquivos e personalização completa.',
  },
];

const INSTALL_PHASES = [
  { pct: 12, log: 'mkfs.ext4 -L "Ubuntu-26.04-Mobile" /dev/ios-vfs2 ... OK' },
  { pct: 28, log: `squashfs: extraindo ${ISO_DATA.squashfsInodes} inodes de minimal.squashfs...` },
  { pct: 46, log: `dpkg: configurando ${ISO_DATA.totalPackages} pacotes base Ubuntu 26.04.1 LTS...` },
  { pct: 64, log: 'apt-get: configurando firefox, gnome-shell (50.1), nautilus e bash...' },
  { pct: 82, log: 'toolchain: registrando gcc 13.2, python 3.14, nodejs 20 e compiladores...' },
  { pct: 95, log: 'grub-install --target=arm64-efi: atualizando GNU GRUB 2.12...' },
  { pct: 100, log: 'Instalação do Ubuntu 26.04.1 LTS concluída sem erros!' },
];

export function InstallerApp() {
  const {
    settings,
    updateSettings,
    setInstalledExtra,
    resetFileSystem,
    rebootSystem,
    windows,
    closeWindow,
  } = useUbuntu();

  const [step, setStep] = useState(1);
  const [sysLang, setSysLang] = useState(settings.systemLanguage || 'pt-BR');
  const [installAction, setInstallAction] = useState<'install' | 'try'>('install');
  const [bundle, setBundle] = useState<'standard' | 'pro'>('pro');
  const [withVsCode, setWithVsCode] = useState(true);
  const [withCompilers, setWithCompilers] = useState(true);
  const [diskMode, setDiskMode] = useState<'keep' | 'erase'>('keep');

  const [userName, setUserName] = useState(settings.userName);
  const [hostname, setHostname] = useState(settings.hostname);
  const [lockPin, setLockPin] = useState(settings.lockPin ?? '');
  const [theme, setTheme] = useState<'dark' | 'light'>(settings.theme);
  const [accentColor, setAccentColor] = useState(settings.accentColor);

  const [progressPct, setProgressPct] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [showDpkgLog, setShowDpkgLog] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [done, setDone] = useState(false);

  const closeSelf = () => {
    const win = windows.find((w) => w.appId === 'installer');
    if (win) closeWindow(win.id);
  };

  useEffect(() => {
    if (step !== 6 || done) return;

    setProgressPct(4);
    setLogs([`[ubuntu-installer] Iniciando instalação (${ISO_DATA.distroName})...`]);

    let phaseIdx = 0;
    const phaseTimer = window.setInterval(() => {
      const phase = INSTALL_PHASES[phaseIdx];
      if (!phase) {
        window.clearInterval(phaseTimer);
        return;
      }
      setProgressPct(phase.pct);
      setLogs((prev) => [...prev, `[${String(phase.pct).padStart(3, ' ')}%] ${phase.log}`]);
      phaseIdx++;

      if (phase.pct >= 100) {
        if (diskMode === 'erase') {
          resetFileSystem();
        }
        const pkgsToAdd: string[] = [];
        if (bundle === 'pro' || withVsCode) pkgsToAdd.push('code');
        if (bundle === 'pro' || withCompilers) pkgsToAdd.push(...COMPILER_PKGS);

        if (pkgsToAdd.length > 0) {
          setInstalledExtra((prev) => {
            const merged = [...prev];
            for (const p of pkgsToAdd) {
              if (!merged.includes(p)) merged.push(p);
            }
            return merged;
          });
        }

        updateSettings({
          userName: userName.trim() || 'ubuntu',
          hostname: hostname.trim() || 'ubuntu-mobile',
          lockPin: lockPin.trim() || null,
          theme,
          accentColor,
          systemLanguage: sysLang,
          isSystemInstalled: true,
        });
        setDone(true);
      }
    }, 750);

    const slideTimer = window.setInterval(() => {
      setSlideIdx((s) => (s + 1) % INSTALL_SLIDES.length);
    }, 2400);

    return () => {
      window.clearInterval(phaseTimer);
      window.clearInterval(slideTimer);
    };
  }, [
    step,
    done,
    diskMode,
    bundle,
    withVsCode,
    withCompilers,
    userName,
    hostname,
    lockPin,
    theme,
    accentColor,
    sysLang,
    resetFileSystem,
    setInstalledExtra,
    updateSettings,
  ]);

  const handleNext = () => {
    if (step === 2 && installAction === 'try') {
      closeSelf();
      return;
    }
    if (step === 3 && bundle === 'pro') {
      setWithVsCode(true);
      setWithCompilers(true);
    }
    setStep((s) => Math.min(6, s + 1));
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 12, gap: 10 }}>
      {/* Cabeçalho + Stepper Ubuntu */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <UbuntuEmblem size={36} />
          <div style={{ flex: 1 }}>
            <strong style={{ fontSize: 15 }}>Instalador do Ubuntu 26.04.1 LTS</strong>
            <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>
              Etapa {step} de 6 • Resolute Raccoon Desktop Installer
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 4 }}>
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div
              key={idx}
              style={{
                flex: 1,
                height: 5,
                borderRadius: 999,
                background: idx <= step ? '#E95420' : 'rgba(255,255,255,0.12)',
              }}
            />
          ))}
        </div>
      </div>

      {/* Corpo da Etapa */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {step === 1 && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <Languages size={16} color="#E95420" /> Bem-vindo! Escolha seu idioma
            </strong>
            {[
              { id: 'pt-BR', label: 'Português (Brasil)', desc: 'Padrão completo em português' },
              { id: 'en-US', label: 'English (United States)', desc: 'International workstation layout' },
              { id: 'es-ES', label: 'Español', desc: 'Idioma español predeterminado' },
            ].map((lang) => (
              <button
                key={lang.id}
                type="button"
                className={`yaru-btn ${sysLang === lang.id ? 'primary' : ''}`}
                style={{ justifyContent: 'space-between', padding: '10px 12px', textAlign: 'left' }}
                onClick={() => setSysLang(lang.id)}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{lang.label}</div>
                  <div style={{ fontSize: 11, opacity: 0.85 }}>{lang.desc}</div>
                </div>
                {sysLang === lang.id && <CheckCircle2 size={16} />}
              </button>
            ))}

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--yaru-text-dim)', marginTop: 4 }}>
              <Keyboard size={14} /> Layout do teclado: <strong>Português (Brasil ABNT2 / iOS Touch)</strong>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 14 }}>O que você deseja fazer no Ubuntu 26.04?</strong>

            {[
              {
                id: 'install' as const,
                title: 'Instalar Ubuntu 26.04.1 LTS',
                desc: 'Configura conta, temas Yaru, Firefox, VS Code, compiladores e grava a instalação completa.',
              },
              {
                id: 'try' as const,
                title: 'Experimentar Ubuntu (Sessão Live)',
                desc: 'Fecha o assistente e usa o sistema imediatamente sem alterar sua configuração atual.',
              },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`yaru-btn ${installAction === opt.id ? 'primary' : ''}`}
                style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 12, gap: 4, textAlign: 'left' }}
                onClick={() => setInstallAction(opt.id)}
              >
                <span style={{ fontWeight: 700, fontSize: 14 }}>{opt.title}</span>
                <span style={{ fontSize: 12, opacity: 0.9, lineHeight: 1.4 }}>{opt.desc}</span>
              </button>
            ))}
          </div>
        )}

        {step === 3 && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <Layers size={16} color="#E95420" /> Aplicativos e Ferramentas de Desenvolvimento
            </strong>

            {[
              {
                id: 'pro' as const,
                title: 'Instalação Completa (Desenvolvedor Pro)',
                desc: 'Firefox, Arquivos, Terminal, VS Code + 25 Linguagens (C, C++, Java, C#, Rust, Go, Python, SQL...).',
              },
              {
                id: 'standard' as const,
                title: 'Instalação Padrão Ubuntu',
                desc: 'Firefox, Terminal, Arquivos, Editor GNOME, Central Ubuntu, Monitor, Calculadora e Notas.',
              },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`yaru-btn ${bundle === opt.id ? 'primary' : ''}`}
                style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 12, gap: 4, textAlign: 'left' }}
                onClick={() => {
                  setBundle(opt.id);
                  if (opt.id === 'pro') {
                    setWithVsCode(true);
                    setWithCompilers(true);
                  }
                }}
              >
                <span style={{ fontWeight: 700, fontSize: 13.5 }}>{opt.title}</span>
                <span style={{ fontSize: 11.5, opacity: 0.9, lineHeight: 1.35 }}>{opt.desc}</span>
              </button>
            ))}

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={withVsCode}
                onChange={(e) => setWithVsCode(e.target.checked)}
              />
              Instalar Visual Studio Code (pacote <code>code</code>)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={withCompilers}
                onChange={(e) => setWithCompilers(e.target.checked)}
              />
              Instalar Toolchains (GCC, Python, Node, Go, Rust, Java, SQL)
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <HardDrive size={16} color="#E95420" /> Tipo de Instalação & Disco (/dev/ios-vfs)
            </strong>

            <div style={{ display: 'flex', height: 22, borderRadius: 6, overflow: 'hidden', fontSize: 10, fontWeight: 700 }}>
              <div style={{ width: '10%', background: '#3B82F6', display: 'grid', placeItems: 'center', color: '#fff' }}>
                EFI
              </div>
              <div style={{ width: '76%', background: '#E95420', display: 'grid', placeItems: 'center', color: '#fff' }}>
                / ext4 (32 GB — Ubuntu 26.04.1 LTS)
              </div>
              <div style={{ width: '14%', background: '#77216F', display: 'grid', placeItems: 'center', color: '#fff' }}>
                swap
              </div>
            </div>

            {[
              {
                id: 'keep' as const,
                title: 'Instalar mantendo meus arquivos em /home/ubuntu',
                desc: 'Preserva scripts, códigos e projetos existentes enquanto instala os novos pacotes.',
              },
              {
                id: 'erase' as const,
                title: 'Apagar disco virtual e instalar Ubuntu limpo',
                desc: 'Restaura o VFS padrão da ISO ubuntu-26.04.1-desktop-amd64.iso antes de configurar.',
              },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`yaru-btn ${diskMode === opt.id ? 'primary' : ''}`}
                style={{ flexDirection: 'column', alignItems: 'flex-start', padding: 11, gap: 3, textAlign: 'left' }}
                onClick={() => setDiskMode(opt.id)}
              >
                <span style={{ fontWeight: 700, fontSize: 13 }}>{opt.title}</span>
                <span style={{ fontSize: 11.5, opacity: 0.9 }}>{opt.desc}</span>
              </button>
            ))}
          </div>
        )}

        {step === 5 && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <UserCheck size={16} color="#E95420" /> Quem é você? (Conta & Aparência)
            </strong>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', marginBottom: 3 }}>Usuário Linux</div>
                <input
                  className="yaru-input"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  style={{ fontSize: 16 }}
                  autoCapitalize="off"
                />
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', marginBottom: 3 }}>Hostname</div>
                <input
                  className="yaru-input"
                  value={hostname}
                  onChange={(e) => setHostname(e.target.value)}
                  style={{ fontSize: 16 }}
                  autoCapitalize="off"
                />
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', marginBottom: 3 }}>
                Senha de login GDM (opcional — deixe em branco para entrar automático)
              </div>
              <input
                className="yaru-input"
                type="password"
                inputMode="numeric"
                value={lockPin}
                onChange={(e) => setLockPin(e.target.value)}
                placeholder="Ex: 1234"
                style={{ fontSize: 16 }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`yaru-btn ${theme === 'dark' ? 'primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setTheme('dark')}
              >
                Tema Escuro (Yaru)
              </button>
              <button
                type="button"
                className={`yaru-btn ${theme === 'light' ? 'primary' : ''}`}
                style={{ flex: 1 }}
                onClick={() => setTheme('light')}
              >
                Tema Claro (Yaru)
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, justifyContent: 'center', paddingTop: 2 }}>
              {YARU_ACCENTS.slice(0, 7).map((acc) => (
                <button
                  key={acc.color}
                  type="button"
                  onClick={() => setAccentColor(acc.color)}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    background: acc.color,
                    border: accentColor === acc.color ? '3px solid #fff' : 'none',
                  }}
                  title={acc.name}
                />
              ))}
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                {done ? <CheckCircle2 size={17} color="#22C55E" /> : <Cpu size={16} color="#E95420" />}
                {done ? 'Instalação Concluída!' : 'Instalando Ubuntu 26.04.1 LTS...'}
              </strong>
              <span className="mono" style={{ fontSize: 12, color: '#E95420', fontWeight: 700 }}>
                {progressPct}%
              </span>
            </div>

            <div style={{ width: '100%', height: 10, background: 'rgba(255,255,255,0.1)', borderRadius: 999, overflow: 'hidden' }}>
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  background: done ? '#22C55E' : 'linear-gradient(90deg, #E95420, #F59E0B)',
                  transition: 'width 0.35s ease',
                }}
              />
            </div>

            {/* Slide informativo estilo Ubuntu Installer */}
            <div
              style={{
                padding: 12,
                borderRadius: 10,
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--yaru-border)',
              }}
            >
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#F97316', marginBottom: 4 }}>
                {INSTALL_SLIDES[slideIdx].title}
              </div>
              <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)', lineHeight: 1.45 }}>
                {INSTALL_SLIDES[slideIdx].body}
              </div>
            </div>

            <button
              type="button"
              className="yaru-btn"
              style={{ alignSelf: 'flex-start', fontSize: 11.5 }}
              onClick={() => setShowDpkgLog((v) => !v)}
            >
              <Terminal size={13} /> {showDpkgLog ? 'Ocultar' : 'Ver'} log do terminal (dpkg)
            </button>

            {showDpkgLog && (
              <div
                className="mono"
                style={{
                  background: '#1E0818',
                  color: '#86EFAC',
                  padding: 8,
                  borderRadius: 8,
                  fontSize: 11,
                  maxHeight: 120,
                  overflowY: 'auto',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {logs.join('\n')}
              </div>
            )}

            {done && (
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button type="button" className="yaru-btn primary" style={{ flex: 1 }} onClick={rebootSystem}>
                  <RotateCcw size={14} /> Reiniciar Agora (GRUB)
                </button>
                <button type="button" className="yaru-btn" style={{ flex: 1 }} onClick={closeSelf}>
                  Continuar Usando
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Rodapé de Navegação */}
      {step < 6 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <button
            type="button"
            className="yaru-btn"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            <ChevronLeft size={15} /> Voltar
          </button>
          <button type="button" className="yaru-btn primary" onClick={handleNext}>
            {step === 5 ? 'Instalar Agora' : step === 2 && installAction === 'try' ? 'Experimentar' : 'Avançar'}
            <ChevronRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
