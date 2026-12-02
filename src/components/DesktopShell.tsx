import {
  Activity,
  BatteryCharging,
  Bell,
  BookOpen,
  Calculator,
  Calendar,
  Code2,
  Download,
  FileCode2,
  Folder,
  Globe,
  Grid,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Minus,
  Moon,
  Power,
  RotateCcw,
  Server,
  Settings,
  ShoppingBag,
  StickyNote,
  Sun,
  Terminal,
  Volume2,
  Wifi,
  X,
  type LucideProps,
} from 'lucide-react';
import { type FC, useEffect, useState } from 'react';
import { CalculatorApp } from '../apps/CalculatorApp';
import { DocsApp } from '../apps/DocsApp';
import { EditorApp } from '../apps/EditorApp';
import { FilesApp } from '../apps/FilesApp';
import { FirefoxApp } from '../apps/FirefoxApp';
import { GalleryApp } from '../apps/GalleryApp';
import { InstallerApp } from '../apps/InstallerApp';
import { MonitorApp } from '../apps/MonitorApp';
import { NotesApp } from '../apps/NotesApp';
import { SettingsApp } from '../apps/SettingsApp';
import { SoftwareApp } from '../apps/SoftwareApp';
import { SshApp } from '../apps/SshApp';
import { TerminalApp } from '../apps/TerminalApp';
import { VSCodeApp } from '../apps/VSCodeApp';
import type { AppId } from '../os/types';
import { useUbuntu, YARU_ACCENTS } from '../os/useUbuntuStore';
import { ISO_DATA } from '../os/vfs';

const APP_CATALOG: {
  id: AppId;
  label: string;
  bg: string;
  icon: FC<LucideProps>;
}[] = [
  { id: 'firefox', label: 'Firefox', bg: 'linear-gradient(135deg, #FF7139, #E66000)', icon: Globe },
  { id: 'terminal', label: 'Terminal', bg: 'linear-gradient(135deg, #4C1239, #300A24)', icon: Terminal },
  { id: 'files', label: 'Arquivos', bg: 'linear-gradient(135deg, #F97316, #E95420)', icon: Folder },
  { id: 'editor', label: 'Código', bg: 'linear-gradient(135deg, #2563EB, #1D4ED8)', icon: Code2 },
  { id: 'vscode', label: 'VS Code', bg: 'linear-gradient(135deg, #0098FF, #007ACC)', icon: FileCode2 },
  { id: 'software', label: 'Central', bg: 'linear-gradient(135deg, #F59E0B, #D97706)', icon: ShoppingBag },
  { id: 'docs', label: 'Docs', bg: 'linear-gradient(135deg, #16A34A, #15803D)', icon: BookOpen },
  { id: 'gallery', label: 'Galeria', bg: 'linear-gradient(135deg, #A855F7, #7E22CE)', icon: ImageIcon },
  { id: 'ssh', label: 'SSH', bg: 'linear-gradient(135deg, #0F766E, #115E59)', icon: Server },
  { id: 'installer', label: 'Instalar', bg: 'linear-gradient(135deg, #E95420, #77216F)', icon: Download },
  { id: 'monitor', label: 'Monitor', bg: 'linear-gradient(135deg, #10B981, #047857)', icon: Activity },
  { id: 'settings', label: 'Ajustes', bg: 'linear-gradient(135deg, #64748B, #334155)', icon: Settings },
  { id: 'calculator', label: 'Calculadora', bg: 'linear-gradient(135deg, #0EA5E9, #0369A1)', icon: Calculator },
  { id: 'notes', label: 'Notas', bg: 'linear-gradient(135deg, #EC4899, #BE185D)', icon: StickyNote },
];

const DOCK_IDS: AppId[] = ['firefox', 'files', 'terminal', 'editor', 'software'];

export function DesktopShell() {
  const {
    settings,
    updateSettings,
    isVsCodeInstalled,
    windows,
    activeWindowId,
    overviewOpen,
    setOverviewOpen,
    drawerOpen,
    setDrawerOpen,
    quickSettingsOpen,
    setQuickSettingsOpen,
    openApp,
    closeWindow,
    focusWindow,
    minimizeAll,
    rebootSystem,
    setStage,
  } = useUbuntu();

  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  );
  const [drawerFilter, setDrawerFilter] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => {
      setClock(
        new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      );
    }, 15_000);
    return () => window.clearInterval(t);
  }, []);

  const wallpaper =
    ISO_DATA.wallpapers.find((w) => w.id === settings.wallpaperId) ||
    ISO_DATA.wallpapers[0];

  const activeWindow = windows.find((w) => w.id === activeWindowId) || null;

  const desktopApps = APP_CATALOG.filter((app) => {
    if (app.id === 'vscode') return isVsCodeInstalled;
    if (app.id === 'installer') return !settings.isSystemInstalled;
    return true;
  });
  const drawerApps = APP_CATALOG.filter(
    (app) => app.id !== 'vscode' || isVsCodeInstalled,
  );
  const dockIds: AppId[] = isVsCodeInstalled
    ? ['firefox', 'files', 'terminal', 'vscode', 'software']
    : DOCK_IDS;

  const renderAppContent = (appId: AppId, filePath?: string) => {
    switch (appId) {
      case 'firefox':
        return <FirefoxApp initialPath={filePath} />;
      case 'installer':
        return <InstallerApp />;
      case 'docs':
        return <DocsApp initialPath={filePath} />;
      case 'gallery':
        return <GalleryApp initialPath={filePath} />;
      case 'ssh':
        return <SshApp initialPath={filePath} />;
      case 'terminal':
        return <TerminalApp />;
      case 'files':
        return <FilesApp initialPath={filePath} />;
      case 'editor':
        return <EditorApp initialPath={filePath} />;
      case 'vscode':
        return <VSCodeApp initialPath={filePath} />;
      case 'monitor':
        return <MonitorApp />;
      case 'settings':
        return <SettingsApp />;
      case 'software':
        return <SoftwareApp />;
      case 'calculator':
        return <CalculatorApp />;
      case 'notes':
        return <NotesApp />;
    }
  };

  return (
    <div
      className="ubuntu-desktop"
      style={{ backgroundImage: `url("${wallpaper.src}")` }}
    >
      {settings.brightness < 100 && (
        <div
          className="brightness-overlay"
          style={{ opacity: (100 - settings.brightness) / 140 }}
        />
      )}

      {/* Barra Superior GNOME 50 */}
      <header className="gnome-topbar">
        <button
          type="button"
          className={`topbar-pill ${overviewOpen ? 'active' : ''}`}
          onClick={() => {
            setDrawerOpen(false);
            setQuickSettingsOpen(false);
            setCalendarOpen(false);
            setOverviewOpen((v) => !v);
          }}
        >
          <LayoutGrid size={13} />
          Atividades
        </button>

        <button
          type="button"
          className={`topbar-pill tabular ${calendarOpen ? 'active' : ''}`}
          style={{ fontSize: 13, fontWeight: 700 }}
          onClick={() => {
            setOverviewOpen(false);
            setDrawerOpen(false);
            setQuickSettingsOpen(false);
            setCalendarOpen((v) => !v);
          }}
        >
          {clock}
        </button>

        <button
          type="button"
          className={`topbar-pill ${quickSettingsOpen ? 'active' : ''}`}
          onClick={() => {
            setOverviewOpen(false);
            setDrawerOpen(false);
            setCalendarOpen(false);
            setQuickSettingsOpen((v) => !v);
          }}
          aria-label="Configurações Rápidas GNOME"
        >
          <Wifi size={13} />
          <Volume2 size={13} />
          <BatteryCharging size={14} color="#4ADE80" />
        </button>
      </header>

      {/* Área de Trabalho + Janela Aberta */}
      <main className="desktop-workspace">
        <div className="desktop-icons-grid">
          {desktopApps.map((app) => {
            const Icon = app.icon;
            return (
              <button
                key={app.id}
                type="button"
                className="desktop-icon-btn"
                onClick={() => openApp(app.id)}
              >
                <div className="app-tile" style={{ background: app.bg }}>
                  <Icon size={25} color="#fff" />
                </div>
                <span className="desktop-icon-label">{app.label}</span>
              </button>
            );
          })}
        </div>

        {/* Janela do App Ativo (Estilo Yaru Mobile) */}
        {activeWindow && (
          <section className="app-window" aria-label={activeWindow.title}>
            <div className="yaru-titlebar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: 'var(--yaru-accent)',
                    flexShrink: 0,
                  }}
                />
                <span className="yaru-title">{activeWindow.title}</span>
              </div>
              <div className="yaru-win-btns">
                <button
                  type="button"
                  className="yaru-win-btn"
                  onClick={minimizeAll}
                  title="Minimizar para Área de Trabalho"
                >
                  <Minus size={14} />
                </button>
                <button
                  type="button"
                  className="yaru-win-btn close"
                  onClick={() => closeWindow(activeWindow.id)}
                  title="Fechar aplicativo"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className="app-body">
              {renderAppContent(activeWindow.appId, activeWindow.filePath)}
            </div>
          </section>
        )}
      </main>

      {/* Dock Ubuntu Mobile Inferior */}
      <footer className="ubuntu-dock-wrap">
        <div className="ubuntu-dock">
          {dockIds.map((id) => {
            const app = APP_CATALOG.find((a) => a.id === id)!;
            const Icon = app.icon;
            const isOpen = windows.some((w) => w.appId === id);
            return (
              <button
                key={id}
                type="button"
                className="dock-item"
                style={{ background: app.bg }}
                onClick={() => openApp(id)}
                title={app.label}
              >
                <Icon size={21} color="#fff" />
                {isOpen && <span className="dock-dot" />}
              </button>
            );
          })}

          <button
            type="button"
            className="dock-item"
            style={{ background: 'rgba(255,255,255,0.14)' }}
            onClick={() => {
              setOverviewOpen(false);
              setQuickSettingsOpen(false);
              setCalendarOpen(false);
              setDrawerOpen((v) => !v);
            }}
            title="Mostrar Aplicativos"
          >
            <Grid size={21} color="#fff" />
          </button>
        </div>
      </footer>

      {/* Overlay: Calendário & Notificações GNOME */}
      {calendarOpen && (() => {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells = Array.from({ length: firstDay + daysInMonth }, (_, i) =>
          i < firstDay ? null : i - firstDay + 1,
        );
        return (
          <div className="overlay-backdrop" onClick={() => setCalendarOpen(false)}>
            <div className="qs-card" style={{ gap: 12 }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, textTransform: 'capitalize' }}>
                  <Calendar size={16} color="var(--yaru-accent)" />
                  {now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
                </strong>
                <span className="tabular" style={{ fontSize: 12, color: '#9CA3AF' }}>{year}</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center', fontSize: 11.5 }}>
                {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, idx) => (
                  <div key={`${d}_${idx}`} style={{ color: '#9CA3AF', fontWeight: 700 }}>{d}</div>
                ))}
                {cells.map((day, idx) => {
                  const isToday = day === now.getDate();
                  return (
                    <div
                      key={idx}
                      style={{
                        padding: '5px 0',
                        borderRadius: 999,
                        background: isToday ? 'var(--yaru-accent)' : 'transparent',
                        color: isToday ? '#fff' : day ? '#E5E7EB' : 'transparent',
                        fontWeight: isToday ? 800 : 500,
                      }}
                    >
                      {day ?? ''}
                    </div>
                  );
                })}
              </div>

              <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#D1D5DB' }}>
                  <Bell size={13} color="var(--yaru-accent)" /> Notificações do Sistema
                </div>
                <div style={{ fontSize: 12, background: 'rgba(255,255,255,0.06)', padding: '7px 9px', borderRadius: 8 }}>
                  {settings.isSystemInstalled
                    ? `Ubuntu ${ISO_DATA.distroName} instalado • ${ISO_DATA.totalPackages} pacotes ativos.`
                    : 'Sessão Live ativa — toque em "Instalar" para configurar o sistema completo.'}
                </div>
                {isVsCodeInstalled && (
                  <div style={{ fontSize: 12, background: 'rgba(0,122,204,0.18)', padding: '7px 9px', borderRadius: 8 }}>
                    Visual Studio Code + 25 compiladores disponíveis.
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Overlay: GNOME Quick Settings */}
      {quickSettingsOpen && (
        <div
          className="overlay-backdrop"
          onClick={() => setQuickSettingsOpen(false)}
        >
          <div className="qs-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                {settings.userName}@{settings.hostname}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '6px 9px', borderRadius: 999 }}
                  onClick={() => {
                    setQuickSettingsOpen(false);
                    setStage('locked');
                  }}
                  title="Bloquear tela"
                >
                  <Lock size={14} />
                </button>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '6px 9px', borderRadius: 999 }}
                  onClick={rebootSystem}
                  title="Reiniciar Ubuntu"
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span>Brilho da Tela</span>
                <span>{settings.brightness}%</span>
              </div>
              <input
                type="range"
                min={35}
                max={100}
                value={settings.brightness}
                onChange={(e) => updateSettings({ brightness: Number(e.target.value) })}
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="yaru-btn"
                style={{ flex: 1, background: '#323238', color: '#fff' }}
                onClick={() =>
                  updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
                }
              >
                {settings.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                {settings.theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}
              </button>
              <button
                type="button"
                className="yaru-btn"
                style={{ flex: 1, background: '#323238', color: '#fff' }}
                onClick={() => openApp('settings')}
              >
                <Settings size={14} /> Ajustes
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
              {YARU_ACCENTS.slice(0, 6).map((a) => (
                <button
                  key={a.color}
                  type="button"
                  onClick={() => updateSettings({ accentColor: a.color })}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    background: a.color,
                    border: settings.accentColor === a.color ? '2px solid #fff' : 'none',
                  }}
                />
              ))}
            </div>

            <button
              type="button"
              className="yaru-btn primary"
              onClick={rebootSystem}
            >
              <Power size={14} /> Reiniciar Sessão Ubuntu
            </button>
          </div>
        </div>
      )}

      {/* Overlay: Multitarefa / Atividades */}
      {overviewOpen && (
        <div
          className="overlay-backdrop"
          onClick={() => setOverviewOpen(false)}
          style={{ gap: 14 }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: 18 }}>Atividades • Janelas ({windows.length})</h3>
            <button type="button" className="yaru-btn" onClick={minimizeAll}>
              Mostrar Desktop
            </button>
          </div>

          {windows.length === 0 ? (
            <div style={{ margin: 'auto', textAlign: 'center', color: '#D1D5DB', fontSize: 14 }}>
              Nenhum aplicativo aberto no momento. Toque no Dock abaixo para abrir.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {windows.map((w) => {
                const app = APP_CATALOG.find((a) => a.id === w.appId)!;
                const Icon = app.icon;
                return (
                  <div
                    key={w.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      focusWindow(w.id);
                    }}
                    style={{
                      background: '#27272D',
                      border:
                        activeWindowId === w.id
                          ? '2px solid var(--yaru-accent)'
                          : '1px solid rgba(255,255,255,0.16)',
                      borderRadius: 16,
                      padding: 14,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div className="app-tile" style={{ width: 38, height: 38, background: app.bg }}>
                        <Icon size={18} color="#fff" />
                      </div>
                      <button
                        type="button"
                        className="yaru-win-btn close"
                        onClick={(e) => {
                          e.stopPropagation();
                          closeWindow(w.id);
                        }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                    <strong style={{ fontSize: 13.5 }}>{w.title}</strong>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Overlay: GNOME App Drawer (Todos os Apps) */}
      {drawerOpen && (
        <div
          className="overlay-backdrop"
          onClick={() => setDrawerOpen(false)}
          style={{ gap: 16 }}
        >
          <input
            className="yaru-input"
            placeholder="Filtrar aplicativos Ubuntu..."
            value={drawerFilter}
            onChange={(e) => setDrawerFilter(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'rgba(255,255,255,0.12)',
              color: '#fff',
              borderColor: 'rgba(255,255,255,0.2)',
            }}
          />

          <div
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18 }}
            onClick={(e) => e.stopPropagation()}
          >
            {drawerApps.filter((a) =>
              a.label.toLowerCase().includes(drawerFilter.toLowerCase()),
            ).map((app) => {
              const Icon = app.icon;
              return (
                <button
                  key={app.id}
                  type="button"
                  className="desktop-icon-btn"
                  onClick={() => openApp(app.id)}
                >
                  <div className="app-tile" style={{ width: 62, height: 62, background: app.bg }}>
                    <Icon size={28} color="#fff" />
                  </div>
                  <span className="desktop-icon-label" style={{ fontSize: 12.5 }}>
                    {app.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
