import {
  Activity,
  BatteryCharging,
  Calculator,
  Code2,
  FileCode2,
  Folder,
  Grid,
  LayoutGrid,
  Lock,
  Minus,
  Moon,
  Power,
  RotateCcw,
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
import { EditorApp } from '../apps/EditorApp';
import { FilesApp } from '../apps/FilesApp';
import { MonitorApp } from '../apps/MonitorApp';
import { NotesApp } from '../apps/NotesApp';
import { SettingsApp } from '../apps/SettingsApp';
import { SoftwareApp } from '../apps/SoftwareApp';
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
  { id: 'terminal', label: 'Terminal', bg: 'linear-gradient(135deg, #4C1239, #300A24)', icon: Terminal },
  { id: 'files', label: 'Arquivos', bg: 'linear-gradient(135deg, #F97316, #E95420)', icon: Folder },
  { id: 'editor', label: 'Código', bg: 'linear-gradient(135deg, #2563EB, #1D4ED8)', icon: Code2 },
  { id: 'vscode', label: 'VS Code', bg: 'linear-gradient(135deg, #0098FF, #007ACC)', icon: FileCode2 },
  { id: 'software', label: 'Central', bg: 'linear-gradient(135deg, #F59E0B, #D97706)', icon: ShoppingBag },
  { id: 'monitor', label: 'Monitor', bg: 'linear-gradient(135deg, #10B981, #047857)', icon: Activity },
  { id: 'settings', label: 'Ajustes', bg: 'linear-gradient(135deg, #64748B, #334155)', icon: Settings },
  { id: 'calculator', label: 'Calculadora', bg: 'linear-gradient(135deg, #0EA5E9, #0369A1)', icon: Calculator },
  { id: 'notes', label: 'Notas', bg: 'linear-gradient(135deg, #EC4899, #BE185D)', icon: StickyNote },
];

const DOCK_IDS: AppId[] = ['terminal', 'files', 'editor', 'software', 'settings'];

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

  const visibleApps = APP_CATALOG.filter(
    (app) => app.id !== 'vscode' || isVsCodeInstalled,
  );
  const dockIds: AppId[] = isVsCodeInstalled
    ? ['terminal', 'files', 'vscode', 'software', 'settings']
    : DOCK_IDS;

  const renderAppContent = (appId: AppId, filePath?: string) => {
    switch (appId) {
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
            setOverviewOpen((v) => !v);
          }}
        >
          <LayoutGrid size={13} />
          Atividades
        </button>

        <span className="tabular" style={{ fontSize: 13, fontWeight: 700 }}>
          {clock}
        </span>

        <button
          type="button"
          className={`topbar-pill ${quickSettingsOpen ? 'active' : ''}`}
          onClick={() => {
            setOverviewOpen(false);
            setDrawerOpen(false);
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
          {visibleApps.map((app) => {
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
              setDrawerOpen((v) => !v);
            }}
            title="Mostrar Aplicativos"
          >
            <Grid size={21} color="#fff" />
          </button>
        </div>
      </footer>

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
            {visibleApps.filter((a) =>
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
