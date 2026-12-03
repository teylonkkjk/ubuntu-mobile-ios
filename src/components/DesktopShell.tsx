import {
  Activity,
  Battery,
  BatteryCharging,
  Bell,
  BellOff,
  BookOpen,
  Bot,
  Box,
  Calculator,
  Calendar,
  Camera,
  Clipboard,
  Clock,
  CloudSun,
  Code2,
  Columns2,
  Compass,
  Contact,
  Database,
  Download,
  Eye,
  EyeOff,
  FileCode,
  FileCode2,
  Flame,
  Flashlight,
  Folder,
  FolderPlus,
  Gamepad2,
  Grid,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  ListChecks,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Moon,
  Music,
  Network,
  Palette,
  Pin,
  PinOff,
  Power,
  QrCode,
  RotateCcw,
  Rss,
  Scissors,
  Send,
  Server,
  Settings,
  Shield,
  ShoppingBag,
  StickyNote,
  Sun,
  Terminal,
  Trash2,
  UserX,
  Volume2,
  Wallet,
  Wifi,
  Wrench,
  X,
  Zap,
  type LucideProps,
} from 'lucide-react';
import { type FC, Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { parseQuickCommand } from '../os/quickCommands';
import { loadTasks } from '../os/tasksStorage';
import type { AppId, DashboardWidgetId, WorkspaceId } from '../os/types';
import { useUbuntu, YARU_ACCENTS } from '../os/useUbuntuStore';
import { findNodes, getVfsStats, ISO_DATA, mkdir, readFile, TRASH_FILES_DIR } from '../os/vfs';

const AiCopilotApp = lazy(() => import('../apps/AiCopilotApp').then((m) => ({ default: m.AiCopilotApp })));
const AutomationsApp = lazy(() => import('../apps/AutomationsApp').then((m) => ({ default: m.AutomationsApp })));
const CalculatorApp = lazy(() => import('../apps/CalculatorApp').then((m) => ({ default: m.CalculatorApp })));
const CameraApp = lazy(() => import('../apps/CameraApp').then((m) => ({ default: m.CameraApp })));
const ChromiumApp = lazy(() => import('../apps/ChromiumApp').then((m) => ({ default: m.ChromiumApp })));
const ClockApp = lazy(() => import('../apps/ClockApp').then((m) => ({ default: m.ClockApp })));
const ContactsApp = lazy(() => import('../apps/ContactsApp').then((m) => ({ default: m.ContactsApp })));
const DevToolsApp = lazy(() => import('../apps/DevToolsApp').then((m) => ({ default: m.DevToolsApp })));
const DockerApp = lazy(() => import('../apps/DockerApp').then((m) => ({ default: m.DockerApp })));
const DocsApp = lazy(() => import('../apps/DocsApp').then((m) => ({ default: m.DocsApp })));
const EditorApp = lazy(() => import('../apps/EditorApp').then((m) => ({ default: m.EditorApp })));
const FilesApp = lazy(() => import('../apps/FilesApp').then((m) => ({ default: m.FilesApp })));
const GalleryApp = lazy(() => import('../apps/GalleryApp').then((m) => ({ default: m.GalleryApp })));
const GamesApp = lazy(() => import('../apps/GamesApp').then((m) => ({ default: m.GamesApp })));
const HabitsApp = lazy(() => import('../apps/HabitsApp').then((m) => ({ default: m.HabitsApp })));
const InstallerApp = lazy(() => import('../apps/InstallerApp').then((m) => ({ default: m.InstallerApp })));
const MediaPlayerApp = lazy(() => import('../apps/MediaPlayerApp').then((m) => ({ default: m.MediaPlayerApp })));
const MonitorApp = lazy(() => import('../apps/MonitorApp').then((m) => ({ default: m.MonitorApp })));
const NetToolsApp = lazy(() => import('../apps/NetToolsApp').then((m) => ({ default: m.NetToolsApp })));
const NotesApp = lazy(() => import('../apps/NotesApp').then((m) => ({ default: m.NotesApp })));
const PaintApp = lazy(() => import('../apps/PaintApp').then((m) => ({ default: m.PaintApp })));
const QrConverterApp = lazy(() => import('../apps/QrConverterApp').then((m) => ({ default: m.QrConverterApp })));
const ReaderApp = lazy(() => import('../apps/ReaderApp').then((m) => ({ default: m.ReaderApp })));
const RemotePcApp = lazy(() => import('../apps/RemotePcApp').then((m) => ({ default: m.RemotePcApp })));
const RestClientApp = lazy(() => import('../apps/RestClientApp').then((m) => ({ default: m.RestClientApp })));
const RssApp = lazy(() => import('../apps/RssApp').then((m) => ({ default: m.RssApp })));
const ScriptHubApp = lazy(() => import('../apps/ScriptHubApp').then((m) => ({ default: m.ScriptHubApp })));
const SensorsApp = lazy(() => import('../apps/SensorsApp').then((m) => ({ default: m.SensorsApp })));
const SettingsApp = lazy(() => import('../apps/SettingsApp').then((m) => ({ default: m.SettingsApp })));
const SoftwareApp = lazy(() => import('../apps/SoftwareApp').then((m) => ({ default: m.SoftwareApp })));
const SqlStudioApp = lazy(() => import('../apps/SqlStudioApp').then((m) => ({ default: m.SqlStudioApp })));
const SshApp = lazy(() => import('../apps/SshApp').then((m) => ({ default: m.SshApp })));
const SystemdApp = lazy(() => import('../apps/SystemdApp').then((m) => ({ default: m.SystemdApp })));
const TasksApp = lazy(() => import('../apps/TasksApp').then((m) => ({ default: m.TasksApp })));
const TerminalApp = lazy(() => import('../apps/TerminalApp').then((m) => ({ default: m.TerminalApp })));
const VaultApp = lazy(() => import('../apps/VaultApp').then((m) => ({ default: m.VaultApp })));
const VSCodeApp = lazy(() => import('../apps/VSCodeApp').then((m) => ({ default: m.VSCodeApp })));
const WalletApp = lazy(() => import('../apps/WalletApp').then((m) => ({ default: m.WalletApp })));
const WeatherApp = lazy(() => import('../apps/WeatherApp').then((m) => ({ default: m.WeatherApp })));
const WebAppRunner = lazy(() => import('../apps/WebAppRunner').then((m) => ({ default: m.WebAppRunner })));

const APP_CATALOG: {
  id: AppId;
  label: string;
  bg: string;
  icon: FC<LucideProps>;
}[] = [
  { id: 'firefox', label: 'Chromium', bg: 'linear-gradient(135deg, #2563EB, #06B6D4)', icon: Compass },
  { id: 'terminal', label: 'Terminal', bg: 'linear-gradient(135deg, #4C1239, #300A24)', icon: Terminal },
  { id: 'files', label: 'Arquivos', bg: 'linear-gradient(135deg, #F97316, #E95420)', icon: Folder },
  { id: 'editor', label: 'Código', bg: 'linear-gradient(135deg, #2563EB, #1D4ED8)', icon: Code2 },
  { id: 'vscode', label: 'VS Code', bg: 'linear-gradient(135deg, #0098FF, #007ACC)', icon: FileCode2 },
  { id: 'software', label: 'Central', bg: 'linear-gradient(135deg, #F59E0B, #D97706)', icon: ShoppingBag },
  { id: 'docs', label: 'Docs', bg: 'linear-gradient(135deg, #16A34A, #15803D)', icon: BookOpen },
  { id: 'gallery', label: 'Galeria', bg: 'linear-gradient(135deg, #A855F7, #7E22CE)', icon: ImageIcon },
  { id: 'media', label: 'Mídia', bg: 'linear-gradient(135deg, #F97316, #C2410C)', icon: Music },
  { id: 'paint', label: 'Pintura', bg: 'linear-gradient(135deg, #EC4899, #9D174D)', icon: Palette },
  { id: 'rest', label: 'API Client', bg: 'linear-gradient(135deg, #3B82F6, #1E40AF)', icon: Send },
  { id: 'ssh', label: 'SSH', bg: 'linear-gradient(135deg, #0F766E, #115E59)', icon: Server },
  { id: 'remote', label: 'PC Remoto', bg: 'linear-gradient(135deg, #6366F1, #3730A3)', icon: Monitor },
  { id: 'installer', label: 'Instalar', bg: 'linear-gradient(135deg, #E95420, #77216F)', icon: Download },
  { id: 'monitor', label: 'Monitor', bg: 'linear-gradient(135deg, #10B981, #047857)', icon: Activity },
  { id: 'settings', label: 'Ajustes', bg: 'linear-gradient(135deg, #64748B, #334155)', icon: Settings },
  { id: 'calculator', label: 'Calculadora', bg: 'linear-gradient(135deg, #0EA5E9, #0369A1)', icon: Calculator },
  { id: 'notes', label: 'Notas', bg: 'linear-gradient(135deg, #EC4899, #BE185D)', icon: StickyNote },
  { id: 'systemd', label: 'Serviços', bg: 'linear-gradient(135deg, #DC2626, #991B1B)', icon: Shield },
  { id: 'weather', label: 'Clima', bg: 'linear-gradient(135deg, #0284C7, #0369A1)', icon: CloudSun },
  { id: 'clock', label: 'Relógio', bg: 'linear-gradient(135deg, #4F46E5, #312E81)', icon: Clock },
  { id: 'camera', label: 'Câmera', bg: 'linear-gradient(135deg, #059669, #065F46)', icon: Camera },
  { id: 'devtools', label: 'DevTools', bg: 'linear-gradient(135deg, #7C3AED, #4C1D95)', icon: Wrench },
  { id: 'vault', label: 'Cofre AES', bg: 'linear-gradient(135deg, #10B981, #065F46)', icon: KeyRound },
  { id: 'tasks', label: 'Tarefas', bg: 'linear-gradient(135deg, #F59E0B, #B45309)', icon: ListChecks },
  { id: 'sqlstudio', label: 'SQL Studio', bg: 'linear-gradient(135deg, #0EA5E9, #1E3A8A)', icon: Database },
  { id: 'converter', label: 'QR & Conv', bg: 'linear-gradient(135deg, #EC4899, #831843)', icon: QrCode },
  { id: 'docker', label: 'Docker', bg: 'linear-gradient(135deg, #0284C7, #075985)', icon: Box },
  { id: 'ai', label: 'IA Ubuntu', bg: 'linear-gradient(135deg, #8B5CF6, #4C1D95)', icon: Bot },
  { id: 'nettools', label: 'NetTools', bg: 'linear-gradient(135deg, #059669, #064E3B)', icon: Network },
  { id: 'games', label: 'Jogos', bg: 'linear-gradient(135deg, #EA580C, #9A3412)', icon: Gamepad2 },
  { id: 'automations', label: 'Automações', bg: 'linear-gradient(135deg, #F59E0B, #B45309)', icon: Zap },
  { id: 'wallet', label: 'Wallet', bg: 'linear-gradient(135deg, #10B981, #047857)', icon: Wallet },
  { id: 'habits', label: 'Hábitos', bg: 'linear-gradient(135deg, #EF4444, #991B1B)', icon: Flame },
  { id: 'reader', label: 'Leitor', bg: 'linear-gradient(135deg, #D97706, #78350F)', icon: BookOpen },
  { id: 'contacts', label: 'Contatos', bg: 'linear-gradient(135deg, #0284C7, #1E3A8A)', icon: Contact },
  { id: 'sensors', label: 'Sensores', bg: 'linear-gradient(135deg, #14B8A6, #115E59)', icon: Compass },
  { id: 'rss', label: 'Notícias RSS', bg: 'linear-gradient(135deg, #EA580C, #C2410C)', icon: Rss },
  { id: 'scripthub', label: 'Script Hub', bg: 'linear-gradient(135deg, #6366F1, #312E81)', icon: FileCode },
];

const DOCK_IDS: AppId[] = ['firefox', 'files', 'terminal', 'editor', 'software'];

export function DesktopShell() {
  const {
    vfs,
    setVfs,
    settings,
    updateSettings,
    isVsCodeInstalled,
    windows,
    activeWindowId,
    splitWindowId,
    toggleSplitView,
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
    toast,
    showToast,
    customApps,
    launchCustomApp,
    activeWorkspace,
    setActiveWorkspace,
    clipboardHistory,
    copyToClipboard,
    clearClipboardHistory,
    deviceBattery,
    torchOn,
    toggleTorch,
    triggerHaptic,
    notifications,
    clearNotifications,
    togglePinSystemApp,
    desktopFolders,
    createDesktopFolder,
    deleteDesktopFolder,
    toggleAppInFolder,
    openInSplitView,
    liveActivity,
    guestMode,
    enterGuestMode,
    exitGuestMode,
    applySystemProfile,
    takeSystemScreenshot,
  } = useUbuntu();

  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  );
  const [drawerFilter, setDrawerFilter] = useState('');
  const [globalQuery, setGlobalQuery] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [iconOrgOpen, setIconOrgOpen] = useState(false);
  const [splitRatio, setSplitRatio] = useState(50);
  const [isLandscape, setIsLandscape] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : false,
  );
  const [ctxMenu, setCtxMenu] = useState<{ appId: AppId; label: string; x: number; y: number } | null>(null);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [floatRect, setFloatRect] = useState({ x: 24, y: 18, w: 660, h: 440 });

  const splitContainerRef = useRef<HTMLElement | null>(null);
  const draggingSplitRef = useRef(false);
  const topBarTouchRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);
  const floatDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const floatResizeRef = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);

  useEffect(() => {
    const onResize = () => setIsLandscape(window.innerWidth >= 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.code === 'Space') || (e.metaKey && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setDrawerOpen(false);
        setQuickSettingsOpen(false);
        setCalendarOpen(false);
        setOverviewOpen((v) => !v);
        return;
      }
      if (e.altKey && (e.key === '1' || e.key === '2' || e.key === '3')) {
        e.preventDefault();
        setActiveWorkspace(Number(e.key) as WorkspaceId);
        return;
      }
      if (e.altKey && e.key === 'Tab') {
        e.preventDefault();
        const inWs = windows.filter((w) => (w.workspace ?? 1) === activeWorkspace);
        if (inWs.length > 0) {
          const curIdx = inWs.findIndex((w) => w.id === activeWindowId);
          const next = inWs[(curIdx + 1) % inWs.length];
          focusWindow(next.id);
        }
        return;
      }
      if (e.key === 'Escape') {
        setCtxMenu(null);
        setOpenFolderId(null);
        setOverviewOpen(false);
        setDrawerOpen(false);
        setQuickSettingsOpen(false);
        setCalendarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    windows,
    activeWorkspace,
    activeWindowId,
    focusWindow,
    setActiveWorkspace,
    setDrawerOpen,
    setOverviewOpen,
    setQuickSettingsOpen,
  ]);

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

  const wsWindows = windows.filter((w) => (w.workspace ?? 1) === activeWorkspace);
  const activeWindow = wsWindows.find((w) => w.id === activeWindowId) || null;
  const splitWindow =
    splitWindowId && activeWindow && splitWindowId !== activeWindow.id
      ? wsWindows.find((w) => w.id === splitWindowId) || null
      : null;

  const hiddenSet = new Set(settings.hiddenDesktopApps || []);
  const folderedAppIds = new Set(desktopFolders.flatMap((f) => f.appIds));
  const desktopApps = APP_CATALOG.filter((app) => {
    if (hiddenSet.has(app.id) || folderedAppIds.has(app.id)) return false;
    if (app.id === 'vscode') return isVsCodeInstalled;
    if (app.id === 'installer') return !settings.isSystemInstalled;
    return true;
  });
  const drawerApps = APP_CATALOG.filter(
    (app) => app.id !== 'vscode' || isVsCodeInstalled,
  );
  const defaultDockIds: AppId[] = isVsCodeInstalled
    ? ['firefox', 'files', 'terminal', 'vscode', 'remote']
    : DOCK_IDS;
  const dockIds: AppId[] = settings.pinnedDockApps?.length ? settings.pinnedDockApps : defaultDockIds;

  const startLongPress = (appId: AppId, label: string, clientX: number, clientY: number) => {
    longPressedRef.current = false;
    if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      triggerHaptic('medium');
      setCtxMenu({ appId, label, x: clientX, y: clientY });
    }, 480);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleIconClick = (appId: AppId) => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    openApp(appId);
  };

  const renderAppContent = (appId: AppId, filePath?: string) => {
    switch (appId) {
      case 'firefox':
        return <ChromiumApp initialPath={filePath} />;
      case 'installer':
        return <InstallerApp />;
      case 'docs':
        return <DocsApp initialPath={filePath} />;
      case 'gallery':
        return <GalleryApp initialPath={filePath} />;
      case 'media':
        return <MediaPlayerApp initialPath={filePath} />;
      case 'paint':
        return <PaintApp />;
      case 'rest':
        return <RestClientApp />;
      case 'ssh':
        return <SshApp initialPath={filePath} />;
      case 'remote':
        return <RemotePcApp />;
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
      case 'systemd':
        return <SystemdApp />;
      case 'clock':
        return <ClockApp />;
      case 'weather':
        return <WeatherApp />;
      case 'camera':
        return <CameraApp />;
      case 'devtools':
        return <DevToolsApp />;
      case 'vault':
        return <VaultApp />;
      case 'tasks':
        return <TasksApp />;
      case 'sqlstudio':
        return <SqlStudioApp />;
      case 'converter':
        return <QrConverterApp />;
      case 'docker':
        return <DockerApp />;
      case 'ai':
        return <AiCopilotApp initialPrompt={filePath} />;
      case 'nettools':
        return <NetToolsApp />;
      case 'games':
        return <GamesApp />;
      case 'automations':
        return <AutomationsApp />;
      case 'wallet':
        return <WalletApp />;
      case 'habits':
        return <HabitsApp />;
      case 'reader':
        return <ReaderApp />;
      case 'contacts':
        return <ContactsApp />;
      case 'sensors':
        return <SensorsApp />;
      case 'rss':
        return <RssApp />;
      case 'scripthub':
        return <ScriptHubApp />;
      case 'webapp':
        return <WebAppRunner customAppId={filePath} />;
    }
  };

  const activeWidgets: DashboardWidgetId[] = settings.enabledWidgets?.length
    ? settings.enabledWidgets
    : ['clock', 'weather', 'hardware', 'notes'];

  return (
    <div
      className="ubuntu-desktop"
      style={{ backgroundImage: `url("${settings.customWallpaperSrc || wallpaper.src}")` }}
    >
      {settings.brightness < 100 && (
        <div
          className="brightness-overlay"
          style={{ opacity: (100 - settings.brightness) / 140 }}
        />
      )}
      {settings.nightLight && <div className="night-light-overlay" />}

      {/* Barra Superior GNOME 50 (Swipe horizontal troca Área de Trabalho) */}
      <header
        className="gnome-topbar"
        onTouchStart={(e) => {
          const t = e.touches[0];
          topBarTouchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = topBarTouchRef.current;
          topBarTouchRef.current = null;
          if (!start) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - start.x;
          const dy = t.clientY - start.y;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            const next = dx < 0 ? Math.min(3, activeWorkspace + 1) : Math.max(1, activeWorkspace - 1);
            if (next !== activeWorkspace) setActiveWorkspace(next as WorkspaceId);
          }
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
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

          <div style={{ display: 'flex', gap: 2, background: 'rgba(255,255,255,0.08)', borderRadius: 999, padding: '2px 4px' }}>
            {([1, 2, 3] as WorkspaceId[]).map((ws) => {
              const hasWins = windows.some((w) => (w.workspace ?? 1) === ws);
              const active = activeWorkspace === ws;
              return (
                <button
                  key={ws}
                  type="button"
                  onClick={() => setActiveWorkspace(ws)}
                  style={{
                    border: 'none',
                    borderRadius: 999,
                    padding: '2px 7px',
                    fontSize: 11,
                    fontWeight: 700,
                    background: active ? 'var(--yaru-accent)' : 'transparent',
                    color: active ? '#fff' : hasWins ? '#FDE68A' : '#9CA3AF',
                  }}
                  title={`Área de Trabalho ${ws}`}
                >
                  {ws}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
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

          {liveActivity && (
            <button
              type="button"
              className="live-pill"
              onClick={() => openApp(liveActivity.appId)}
              title="Abrir app ativo"
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#4ADE80' }} />
              {liveActivity.label}
            </button>
          )}

          {guestMode && (
            <button
              type="button"
              className="topbar-pill"
              style={{ background: 'rgba(245, 158, 11, 0.28)', color: '#FDE68A', fontSize: 11, fontWeight: 700 }}
              onClick={exitGuestMode}
              title="Encerrar sessão convidado"
            >
              <UserX size={12} /> Sair Convidado
            </button>
          )}
        </div>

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
          {deviceBattery.level !== null && (
            <span className="tabular" style={{ fontSize: 11 }}>{deviceBattery.level}%</span>
          )}
          {deviceBattery.isCharging || deviceBattery.level === null ? (
            <BatteryCharging size={14} color="#4ADE80" />
          ) : (
            <Battery size={14} color={deviceBattery.level <= 20 ? '#EF4444' : '#E5E7EB'} />
          )}
        </button>
      </header>

      {/* Área de Trabalho + Janela Aberta */}
      <main className="desktop-workspace">
        {toast && (
          <div
            role="status"
            style={{
              position: 'absolute',
              top: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 80,
              background: 'rgba(24, 24, 30, 0.94)',
              color: '#F8FAFC',
              border: '1px solid var(--yaru-accent)',
              borderRadius: 999,
              padding: '7px 14px',
              fontSize: 12.5,
              fontWeight: 600,
              boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
              maxWidth: '90%',
              textAlign: 'center',
              pointerEvents: 'none',
            }}
          >
            {toast}
          </div>
        )}

        {!activeWindow && settings.showDesktopWidget !== false && (
          <div
            style={{
              margin: '10px 14px 0',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 8,
            }}
          >
            {activeWidgets.includes('clock') && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'rgba(18, 18, 24, 0.65)',
                  backdropFilter: 'blur(14px)',
                  WebkitBackdropFilter: 'blur(14px)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  color: '#fff',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <div>
                  <div className="tabular mono" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1 }}>
                    {clock}
                  </div>
                  <div style={{ fontSize: 11, color: '#D1D5DB', marginTop: 3, textTransform: 'capitalize' }}>
                    {new Date().toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })} • M{activeWorkspace}
                  </div>
                </div>
                <button type="button" className="yaru-btn" style={{ padding: '5px 8px', fontSize: 11 }} onClick={() => openApp('tasks')}>
                  <ListChecks size={12} color="#FBBF24" /> {loadTasks().filter((t) => t.status !== 'done').length}
                </button>
              </div>
            )}

            {activeWidgets.includes('weather') && (
              <button
                type="button"
                onClick={() => openApp('weather')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'rgba(14, 116, 144, 0.45)',
                  backdropFilter: 'blur(14px)',
                  WebkitBackdropFilter: 'blur(14px)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  color: '#fff',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <CloudSun size={15} color="#7DD3FC" /> Clima Local
                  </div>
                  <div style={{ fontSize: 11, color: '#E0F2FE', marginTop: 2 }}>Toque para previsão</div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 700 }}>Abrir →</span>
              </button>
            )}

            {activeWidgets.includes('hardware') && (
              <button
                type="button"
                onClick={() => openApp('monitor')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'rgba(18, 18, 24, 0.65)',
                  backdropFilter: 'blur(14px)',
                  WebkitBackdropFilter: 'blur(14px)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  color: '#fff',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Activity size={14} color="#4ADE80" /> Sistema VFS
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: '#D1D5DB', marginTop: 2 }}>
                    {getVfsStats(vfs).files} arqs {deviceBattery.level !== null ? `• Bat ${deviceBattery.level}%` : ''}
                  </div>
                </div>
                <span style={{ fontSize: 11, color: '#86EFAC' }}>Monitor</span>
              </button>
            )}

            {activeWidgets.includes('notes') && (
              <button
                type="button"
                onClick={() => openApp('notes')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'rgba(131, 24, 67, 0.45)',
                  backdropFilter: 'blur(14px)',
                  WebkitBackdropFilter: 'blur(14px)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  color: '#fff',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <StickyNote size={14} color="#F9A8D4" /> Notas & Tags
                  </div>
                  <div style={{ fontSize: 11, color: '#FCE7F3', marginTop: 2 }}>Obsidian Markdown</div>
                </div>
                <span style={{ fontSize: 11 }}>Abrir →</span>
              </button>
            )}

            {activeWidgets.includes('remote') && (
              <button
                type="button"
                onClick={() => openApp('remote')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'rgba(55, 48, 163, 0.48)',
                  backdropFilter: 'blur(14px)',
                  WebkitBackdropFilter: 'blur(14px)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  color: '#fff',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Monitor size={14} color="#A5B4FC" /> PC Remoto
                  </div>
                  <div style={{ fontSize: 11, color: '#E0E7FF', marginTop: 2 }}>Tela, Mouse & SSH</div>
                </div>
                <span style={{ fontSize: 11 }}>Conectar →</span>
              </button>
            )}

            {activeWidgets.includes('music') && (
              <button
                type="button"
                onClick={() => openApp(liveActivity ? liveActivity.appId : 'media')}
                style={{
                  padding: '10px 12px',
                  borderRadius: 14,
                  background: 'rgba(154, 52, 18, 0.48)',
                  backdropFilter: 'blur(14px)',
                  WebkitBackdropFilter: 'blur(14px)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  color: '#fff',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Music size={14} color="#FDBA74" /> {liveActivity ? liveActivity.label : 'Player de Mídia'}
                  </div>
                  <div style={{ fontSize: 11, color: '#FFEDD5', marginTop: 2 }}>Áudio e Vídeo Local</div>
                </div>
                <span style={{ fontSize: 11 }}>Tocar →</span>
              </button>
            )}
          </div>
        )}

        <div className="desktop-icons-grid">
          {desktopFolders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              className="desktop-icon-btn"
              onClick={() => setOpenFolderId(folder.id)}
            >
              <div
                className="app-tile"
                style={{
                  background: 'rgba(30, 30, 42, 0.78)',
                  backdropFilter: 'blur(12px)',
                  padding: 6,
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 3,
                }}
              >
                {folder.appIds.slice(0, 4).map((aid) => {
                  const sub = APP_CATALOG.find((x) => x.id === aid);
                  if (!sub) return null;
                  const SubIcon = sub.icon;
                  return (
                    <div
                      key={aid}
                      style={{
                        borderRadius: 5,
                        background: sub.bg,
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <SubIcon size={11} color="#fff" />
                    </div>
                  );
                })}
                {folder.appIds.length === 0 && <Folder size={22} color="#F97316" style={{ gridColumn: 'span 2' }} />}
              </div>
              <span className="desktop-icon-label">{folder.name}</span>
            </button>
          ))}
          {desktopApps.map((app) => {
            const Icon = app.icon;
            return (
              <button
                key={app.id}
                type="button"
                className="desktop-icon-btn"
                onPointerDown={(e) => startLongPress(app.id, app.label, e.clientX, e.clientY)}
                onPointerUp={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  cancelLongPress();
                  setCtxMenu({ appId: app.id, label: app.label, x: e.clientX, y: e.clientY });
                }}
                onClick={() => handleIconClick(app.id)}
              >
                <div className="app-tile" style={{ background: app.bg }}>
                  <Icon size={25} color="#fff" />
                </div>
                <span className="desktop-icon-label">{app.label}</span>
              </button>
            );
          })}
          {customApps.map((app) => (
            <button
              key={app.id}
              type="button"
              className="desktop-icon-btn"
              onClick={() => launchCustomApp(app)}
            >
              <div className="app-tile" style={{ background: app.color, fontSize: 25 }}>
                {app.emoji}
              </div>
              <span className="desktop-icon-label">{app.name}</span>
            </button>
          ))}
        </div>

        {!activeWindow && !overviewOpen && !drawerOpen && (
          <div
            style={{
              position: 'absolute',
              bottom: 10,
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              gap: 6,
              padding: '5px 8px',
              borderRadius: 999,
              background: 'rgba(18, 18, 22, 0.72)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(255,255,255,0.12)',
              zIndex: 4,
              maxWidth: '94%',
              overflowX: 'auto',
            }}
          >
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 9px', fontSize: 11, flexShrink: 0 }}
              onClick={() => {
                const folderName = `Pasta_${new Date().toTimeString().slice(0, 5).replace(':', '')}`;
                const target = `/home/ubuntu/${folderName}`;
                setVfs((prev) => mkdir(prev, target, true));
                showToast(`Pasta criada: ${target}`);
              }}
            >
              <FolderPlus size={12} /> Nova Pasta
            </button>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 9px', fontSize: 11, flexShrink: 0 }}
              onClick={() => openApp('weather')}
            >
              <CloudSun size={12} /> Clima
            </button>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 9px', fontSize: 11, flexShrink: 0 }}
              onClick={() => openApp('systemd')}
            >
              <Shield size={12} /> Serviços
            </button>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 9px', fontSize: 11, flexShrink: 0 }}
              onClick={() => openApp('files', TRASH_FILES_DIR)}
            >
              <Trash2 size={12} /> Lixeira
            </button>
          </div>
        )}

        {/* Janelas Ativas / Split View Redimensionável / Janela Flutuante DeX */}
        {activeWindow && (() => {
          const isFloating = isLandscape && settings.floatingWindowMode === true && !splitWindow;
          return (
          <section
            ref={splitContainerRef}
            className={`app-window ${isFloating ? 'floating-window' : ''}`}
            aria-label={activeWindow.title}
            style={
              splitWindow
                ? {
                    display: 'flex',
                    flexDirection: isLandscape ? 'row' : 'column',
                    background: '#09090B',
                  }
                : isFloating
                  ? {
                      left: floatRect.x,
                      top: floatRect.y,
                      width: floatRect.w,
                      height: floatRect.h,
                    }
                  : undefined
            }
          >
            {[activeWindow, ...(splitWindow ? [splitWindow] : [])].map((win, idx) => (
              <Fragment key={win.id}>
                {splitWindow && idx === 1 && (
                  <div
                    role="separator"
                    aria-orientation={isLandscape ? 'vertical' : 'horizontal'}
                    title="Arraste para redimensionar"
                    onPointerDown={(e) => {
                      draggingSplitRef.current = true;
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (!draggingSplitRef.current || !splitContainerRef.current) return;
                      const rect = splitContainerRef.current.getBoundingClientRect();
                      const pct = isLandscape
                        ? ((e.clientX - rect.left) / rect.width) * 100
                        : ((e.clientY - rect.top) / rect.height) * 100;
                      setSplitRatio(Math.min(75, Math.max(25, Math.round(pct))));
                    }}
                    onPointerUp={(e) => {
                      draggingSplitRef.current = false;
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    }}
                    onPointerCancel={() => {
                      draggingSplitRef.current = false;
                    }}
                    style={{
                      flexShrink: 0,
                      width: isLandscape ? 10 : '100%',
                      height: isLandscape ? '100%' : 10,
                      background: '#111116',
                      display: 'grid',
                      placeItems: 'center',
                      cursor: isLandscape ? 'col-resize' : 'row-resize',
                      touchAction: 'none',
                      zIndex: 5,
                    }}
                  >
                    <div
                      style={{
                        width: isLandscape ? 3 : 36,
                        height: isLandscape ? 36 : 3,
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.35)',
                      }}
                    />
                  </div>
                )}
                <div
                  style={{
                    flex: splitWindow ? (idx === 0 ? `0 0 ${splitRatio}%` : '1 1 0%') : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    minWidth: 0,
                    minHeight: 0,
                    background: 'var(--yaru-bg)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    className="yaru-titlebar"
                    style={isFloating ? { cursor: 'grab', touchAction: 'none' } : undefined}
                    onPointerDown={(e) => {
                      if (!isFloating || (e.target as HTMLElement).closest('button')) return;
                      floatDragRef.current = {
                        startX: e.clientX,
                        startY: e.clientY,
                        origX: floatRect.x,
                        origY: floatRect.y,
                      };
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      const d = floatDragRef.current;
                      if (!d) return;
                      setFloatRect((prev) => ({
                        ...prev,
                        x: Math.max(4, Math.min(window.innerWidth - 180, d.origX + (e.clientX - d.startX))),
                        y: Math.max(4, Math.min(window.innerHeight - 140, d.origY + (e.clientY - d.startY))),
                      }));
                    }}
                    onPointerUp={(e) => {
                      floatDragRef.current = null;
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    }}
                  >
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
                      <span className="yaru-title">
                        {win.appId === 'webapp'
                          ? customApps.find((c) => c.id === win.filePath)?.name || win.title
                          : win.title}
                      </span>
                    </div>
                    <div className="yaru-win-btns">
                      {isLandscape && !splitWindow && win.id === activeWindow.id && (
                        <button
                          type="button"
                          className="yaru-win-btn"
                          onClick={() => updateSettings({ floatingWindowMode: !settings.floatingWindowMode })}
                          title={isFloating ? 'Maximizar Janela' : 'Modo Janela Flutuante'}
                        >
                          {isFloating ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
                        </button>
                      )}
                      {wsWindows.length >= 2 && win.id === activeWindow.id && (
                        <button
                          type="button"
                          className="yaru-win-btn"
                          onClick={toggleSplitView}
                          title={splitWindow ? 'Sair da Tela Dividida' : 'Dividir Tela com outro App'}
                          style={splitWindow ? { color: 'var(--yaru-accent)' } : undefined}
                        >
                          <Columns2 size={13} />
                        </button>
                      )}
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
                        onClick={() => closeWindow(win.id)}
                        title="Fechar aplicativo"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="app-body">
                    <Suspense
                      fallback={
                        <div style={{ flex: 1, display: 'grid', placeItems: 'center', fontSize: 13, color: 'var(--yaru-text-dim)' }}>
                          Carregando aplicativo Ubuntu...
                        </div>
                      }
                    >
                      {renderAppContent(win.appId, win.filePath)}
                    </Suspense>
                  </div>
                </div>
              </Fragment>
            ))}
            {isFloating && (
              <div
                title="Redimensionar janela"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  floatResizeRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: floatRect.w,
                    origH: floatRect.h,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const r = floatResizeRef.current;
                  if (!r) return;
                  setFloatRect((prev) => ({
                    ...prev,
                    w: Math.max(320, Math.min(window.innerWidth - 90, r.origW + (e.clientX - r.startX))),
                    h: Math.max(240, Math.min(window.innerHeight - 80, r.origH + (e.clientY - r.startY))),
                  }));
                }}
                onPointerUp={(e) => {
                  floatResizeRef.current = null;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                }}
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: 0,
                  width: 18,
                  height: 18,
                  cursor: 'nwse-resize',
                  touchAction: 'none',
                  background: 'linear-gradient(135deg, transparent 50%, var(--yaru-accent) 50%)',
                  opacity: 0.75,
                  zIndex: 8,
                }}
              />
            )}
          </section>
          );
        })()}
      </main>

      {/* Dock Ubuntu Mobile Inferior */}
      <footer className="ubuntu-dock-wrap">
        <div className="ubuntu-dock">
          {dockIds.map((id) => {
            const app = APP_CATALOG.find((a) => a.id === id);
            if (!app) return null;
            const Icon = app.icon;
            const isOpen = windows.some((w) => w.appId === id);
            return (
              <button
                key={id}
                type="button"
                className="dock-item"
                style={{ background: app.bg }}
                onPointerDown={(e) => startLongPress(id, app.label, e.clientX, e.clientY)}
                onPointerUp={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onContextMenu={(e) => {
                  e.preventDefault();
                  cancelLongPress();
                  setCtxMenu({ appId: id, label: app.label, x: e.clientX, y: e.clientY });
                }}
                onClick={() => handleIconClick(id)}
                title={app.label}
              >
                <Icon size={21} color="#fff" />
                {isOpen && <span className="dock-dot" />}
              </button>
            );
          })}

          {customApps
            .filter((a) => a.pinnedToDock)
            .slice(0, 3)
            .map((app) => (
              <button
                key={app.id}
                type="button"
                className="dock-item"
                style={{ background: app.color, fontSize: 20 }}
                onClick={() => launchCustomApp(app)}
                title={app.name}
              >
                {app.emoji}
              </button>
            ))}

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

              <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#D1D5DB' }}>
                    <Bell size={13} color="var(--yaru-accent)" /> Notificações ({notifications.length})
                  </div>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={clearNotifications}
                    >
                      Limpar
                    </button>
                  )}
                </div>
                <div style={{ fontSize: 12, background: 'rgba(255,255,255,0.06)', padding: '7px 9px', borderRadius: 8 }}>
                  {settings.isSystemInstalled
                    ? `Ubuntu ${ISO_DATA.distroName} instalado • ${ISO_DATA.totalPackages} pacotes ativos.`
                    : 'Sessão Live ativa — toque em "Instalar" para configurar o sistema completo.'}
                </div>
                {notifications.slice(0, 8).map((n) => (
                  <div
                    key={n.id}
                    style={{
                      fontSize: 11.5,
                      background: 'rgba(255,255,255,0.06)',
                      padding: '6px 9px',
                      borderRadius: 8,
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.body}</span>
                    <span className="tabular" style={{ fontSize: 10, color: '#9CA3AF', flexShrink: 0 }}>
                      {new Date(n.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
                {loadTasks().filter((t) => t.status !== 'done').slice(0, 3).map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    className="yaru-btn"
                    style={{ justifyContent: 'space-between', fontSize: 11.5, padding: '6px 9px' }}
                    onClick={() => {
                      setCalendarOpen(false);
                      openApp('tasks');
                    }}
                  >
                    <span>📌 {task.title}</span>
                    {task.dueDate && <span className="mono">{task.dueDate}</span>}
                  </button>
                ))}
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
              <div>
                <span style={{ fontSize: 13.5, fontWeight: 700 }}>
                  {settings.userName}@{settings.hostname}
                </span>
                {deviceBattery.level !== null && (
                  <div style={{ fontSize: 11, color: '#9CA3AF' }}>
                    Bateria: {deviceBattery.level}% {deviceBattery.isCharging ? '• Carregando' : ''}
                  </div>
                )}
              </div>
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
                style={{
                  flex: 1,
                  background: torchOn ? '#F59E0B' : '#323238',
                  color: torchOn ? '#111' : '#fff',
                }}
                onClick={() => void toggleTorch()}
              >
                <Flashlight size={14} />
                {torchOn ? 'Lanterna ON' : 'Lanterna'}
              </button>
              <button
                type="button"
                className="yaru-btn"
                style={{ flex: 1, background: '#323238', color: '#fff' }}
                onClick={() =>
                  updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
                }
              >
                {settings.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                {settings.theme === 'dark' ? 'Claro' : 'Escuro'}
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

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="yaru-btn"
                style={{ flex: 1, fontSize: 11.5 }}
                onClick={() => updateSettings({ showDesktopWidget: settings.showDesktopWidget === false })}
              >
                {settings.showDesktopWidget === false ? 'Mostrar Widget' : 'Ocultar Widget'}
              </button>
              <button
                type="button"
                className={`yaru-btn ${settings.dndEnabled ? 'primary' : ''}`}
                style={{ flex: 1, fontSize: 11.5 }}
                onClick={() => updateSettings({ dndEnabled: !settings.dndEnabled })}
              >
                <BellOff size={13} /> {settings.dndEnabled ? 'DND Ativo' : 'Não Perturbe'}
              </button>
              <button
                type="button"
                className={`yaru-btn ${settings.nightLight ? 'primary' : ''}`}
                style={{ flex: 1, fontSize: 11.5 }}
                onClick={() => updateSettings({ nightLight: !settings.nightLight })}
              >
                <Eye size={13} /> {settings.nightLight ? 'Luz Noturna ON' : 'Luz Noturna'}
              </button>
              <button
                type="button"
                className="yaru-btn"
                style={{ flex: 1, fontSize: 11.5 }}
                onClick={() => {
                  setQuickSettingsOpen(false);
                  void takeSystemScreenshot();
                }}
              >
                <Scissors size={13} /> Print Tela
              </button>
              {isLandscape && (
                <button
                  type="button"
                  className={`yaru-btn ${settings.floatingWindowMode ? 'primary' : ''}`}
                  style={{ flex: 1, fontSize: 11.5 }}
                  onClick={() => updateSettings({ floatingWindowMode: !settings.floatingWindowMode })}
                >
                  <Maximize2 size={12} /> {settings.floatingWindowMode ? 'Janelas DeX' : 'Tela Cheia'}
                </button>
              )}
              <button
                type="button"
                className="yaru-btn"
                style={{ flex: 1, fontSize: 11.5 }}
                onClick={() => {
                  setQuickSettingsOpen(false);
                  setIconOrgOpen(true);
                }}
              >
                <EyeOff size={13} /> Ícones
              </button>
            </div>

            <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 11.5, color: '#D1D5DB', fontWeight: 700 }}>Perfis do Sistema</div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {([
                  { id: 'normal', label: 'Normal' },
                  { id: 'focus', label: 'Foco' },
                  { id: 'night', label: 'Noite' },
                  { id: 'eco', label: 'Eco' },
                  { id: 'work', label: 'Trabalho' },
                ] as const).map((prof) => (
                  <button
                    key={prof.id}
                    type="button"
                    className={`yaru-btn ${(settings.activeProfile || 'normal') === prof.id ? 'primary' : ''}`}
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => applySystemProfile(prof.id)}
                  >
                    {prof.label}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: '#D1D5DB', fontWeight: 700, marginTop: 2 }}>Central de Widgets</div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {([
                  { id: 'clock', label: 'Relógio' },
                  { id: 'weather', label: 'Clima' },
                  { id: 'hardware', label: 'Hardware' },
                  { id: 'notes', label: 'Notas' },
                  { id: 'remote', label: 'PC Remoto' },
                  { id: 'music', label: 'Mídia' },
                ] as { id: DashboardWidgetId; label: string }[]).map((w) => {
                  const enabled = activeWidgets.includes(w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      className={`yaru-btn ${enabled ? 'primary' : ''}`}
                      style={{ padding: '4px 8px', fontSize: 11 }}
                      onClick={() => {
                        const next = enabled
                          ? activeWidgets.filter((x) => x !== w.id)
                          : [...activeWidgets, w.id];
                        updateSettings({ enabledWidgets: next });
                      }}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {clipboardHistory.length > 0 && (
              <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: '#D1D5DB' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Clipboard size={12} /> Área de Transferência ({clipboardHistory.length})
                  </span>
                  <button type="button" className="yaru-btn" style={{ padding: '2px 7px', fontSize: 10.5 }} onClick={clearClipboardHistory}>
                    Limpar
                  </button>
                </div>
                {clipboardHistory.slice(0, 4).map((clip, idx) => (
                  <button
                    key={`${clip.slice(0, 12)}_${idx}`}
                    type="button"
                    className="yaru-btn mono"
                    style={{ justifyContent: 'flex-start', fontSize: 11, padding: '4px 8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    onClick={() => copyToClipboard(clip)}
                  >
                    {clip}
                  </button>
                ))}
              </div>
            )}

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

      {/* Overlay: Multitarefa / Atividades + Busca Global GNOME */}
      {overviewOpen && (() => {
        const quickCmd = parseQuickCommand(globalQuery);
        const executeQuickAction = () => {
          if (!quickCmd) return;
          setGlobalQuery('');
          setOverviewOpen(false);
          if (quickCmd.type === 'toggleTorch') void toggleTorch();
          else if (quickCmd.type === 'setTheme') updateSettings({ theme: quickCmd.theme });
          else if (quickCmd.type === 'setProfile') applySystemProfile(quickCmd.profile);
          else if (quickCmd.type === 'screenshot') void takeSystemScreenshot();
          else if (quickCmd.type === 'lock') setStage('locked');
          else if (quickCmd.type === 'enterGuest') enterGuestMode();
          else if (quickCmd.type === 'openApp') openApp(quickCmd.appId);
          else if (quickCmd.type === 'startTimer') {
            openApp('habits');
            showToast(`Timer sugerido: ${quickCmd.minutes} min (abra Pomodoro Pro)`);
          } else if (quickCmd.type === 'pingHost') {
            openApp('nettools');
            showToast(`Host alvo: ${quickCmd.host}`);
          }
        };
        const gq = globalQuery.trim().toLowerCase();
        let calcPreview: string | null = null;
        if (gq && /^[0-9+\-*/().\s]+$/.test(gq) && /[+\-*/]/.test(gq)) {
          try {
            const val = Function(`"use strict"; return (${gq});`)();
            if (typeof val === 'number' && Number.isFinite(val)) calcPreview = String(val);
          } catch {}
        }
        const matchedApps = gq
          ? drawerApps.filter((a) => a.label.toLowerCase().includes(gq))
          : [];
        const matchedCustomApps = gq
          ? customApps.filter(
              (a) =>
                a.name.toLowerCase().includes(gq) ||
                a.target.toLowerCase().includes(gq),
            )
          : [];
        const matchedFiles = gq
          ? findNodes(vfs, '/home/ubuntu')
              .filter(
                (p) =>
                  p !== '/home/ubuntu' &&
                  p.toLowerCase().includes(gq) &&
                  readFile(vfs, p) !== null,
              )
              .slice(0, 6)
          : [];
        const matchedPkgs = gq
          ? ISO_DATA.packages.filter((p) => p.name.toLowerCase().includes(gq)).slice(0, 5)
          : [];

        return (
          <div
            className="overlay-backdrop"
            onClick={() => setOverviewOpen(false)}
            style={{ gap: 12 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Atividades • Janelas ({windows.length})</h3>
              <button type="button" className="yaru-btn" onClick={minimizeAll}>
                Mostrar Desktop
              </button>
            </div>

            <input
              className="yaru-input"
              placeholder="Busca Global GNOME, cálculo ou > comando (ex: > foco, > lanterna, > print)..."
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && quickCmd) {
                  e.preventDefault();
                  executeQuickAction();
                }
              }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                borderColor: 'rgba(255,255,255,0.22)',
                fontSize: 16,
              }}
            />

            {gq ? (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                {quickCmd && (
                  <button
                    type="button"
                    className="yaru-card"
                    style={{
                      border: '1px solid var(--yaru-accent)',
                      background: 'rgba(233,84,32,0.22)',
                      textAlign: 'left',
                      color: '#fff',
                      cursor: 'pointer',
                    }}
                    onClick={executeQuickAction}
                  >
                    <div style={{ fontSize: 11, color: '#FDE68A', fontWeight: 700 }}>COMANDO RÁPIDO (ENTER)</div>
                    <strong style={{ fontSize: 15 }}>⚡ {quickCmd.label}</strong>
                  </button>
                )}

                {calcPreview && (
                  <div className="yaru-card" style={{ border: '1px solid var(--yaru-accent)' }}>
                    <div style={{ fontSize: 11, color: '#9CA3AF' }}>Calculadora Rápida</div>
                    <strong className="mono" style={{ fontSize: 18 }}>= {calcPreview}</strong>
                  </div>
                )}

                {(matchedApps.length > 0 || matchedCustomApps.length > 0) && (
                  <div className="yaru-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {matchedApps.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        className="yaru-btn primary"
                        onClick={() => {
                          setGlobalQuery('');
                          openApp(app.id);
                        }}
                      >
                        {app.label}
                      </button>
                    ))}
                    {matchedCustomApps.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        className="yaru-btn primary"
                        onClick={() => {
                          setGlobalQuery('');
                          launchCustomApp(app);
                        }}
                      >
                        {app.emoji} {app.name}
                      </button>
                    ))}
                  </div>
                )}

                {matchedFiles.length > 0 && (
                  <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <strong style={{ fontSize: 12, color: '#9CA3AF' }}>Arquivos (/home/ubuntu)</strong>
                    {matchedFiles.map((fp) => (
                      <button
                        key={fp}
                        type="button"
                        className="yaru-btn mono"
                        style={{ justifyContent: 'flex-start', fontSize: 11.5 }}
                        onClick={() => {
                          setGlobalQuery('');
                          const low = fp.toLowerCase();
                          if (/\.(png|jpe?g|pdf)$/i.test(low)) openApp('gallery', fp);
                          else if (/\.(mp3|wav|m4a|mp4|webm)$/i.test(low)) openApp('media', fp);
                          else if (/\.(csv|md)$/i.test(low)) openApp('docs', fp);
                          else openApp(isVsCodeInstalled ? 'vscode' : 'editor', fp);
                        }}
                      >
                        {fp}
                      </button>
                    ))}
                  </div>
                )}

                {matchedPkgs.length > 0 && (
                  <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <strong style={{ fontSize: 12, color: '#9CA3AF' }}>Pacotes Reais ISO</strong>
                    {matchedPkgs.map((p) => (
                      <div key={p.name} className="mono" style={{ fontSize: 11.5, color: '#86EFAC' }}>
                        {p.name} ({p.version})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : windows.length === 0 ? (
              <div style={{ margin: 'auto', textAlign: 'center', color: '#D1D5DB', fontSize: 14 }}>
                Nenhum aplicativo aberto no momento. Toque no Dock abaixo ou pesquise acima.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, overflowY: 'auto' }}>
                {windows.map((w) => {
                  const customApp =
                    w.appId === 'webapp'
                      ? customApps.find((c) => c.id === w.filePath)
                      : undefined;
                  const app = APP_CATALOG.find((a) => a.id === w.appId) || APP_CATALOG[0];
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
                        <div className="app-tile" style={{ width: 38, height: 38, background: customApp ? customApp.color : app.bg, fontSize: customApp ? 20 : undefined }}>
                          {customApp ? customApp.emoji : <Icon size={18} color="#fff" />}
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
                      <strong style={{ fontSize: 13.5 }}>{customApp ? customApp.name : w.title}</strong>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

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
              fontSize: 16,
            }}
          />

          <div
            style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18, overflowY: 'auto', paddingBottom: 16 }}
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
            {customApps
              .filter((a) => a.name.toLowerCase().includes(drawerFilter.toLowerCase()))
              .map((app) => (
                <button
                  key={app.id}
                  type="button"
                  className="desktop-icon-btn"
                  onClick={() => launchCustomApp(app)}
                >
                  <div className="app-tile" style={{ width: 62, height: 62, background: app.color, fontSize: 28 }}>
                    {app.emoji}
                  </div>
                  <span className="desktop-icon-label" style={{ fontSize: 12.5 }}>
                    {app.name}
                  </span>
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Modal Organizar Ícones da Área de Trabalho */}
      {iconOrgOpen && (
        <div className="overlay-backdrop" onClick={() => setIconOrgOpen(false)}>
          <div className="qs-card" style={{ margin: 'auto', maxHeight: '80dvh' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 14 }}>Ícones na Área de Trabalho</strong>
              <button type="button" className="yaru-btn" style={{ padding: '4px 8px' }} onClick={() => setIconOrgOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {APP_CATALOG.map((app) => {
                const isHidden = hiddenSet.has(app.id);
                return (
                  <label
                    key={app.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 9px',
                      borderRadius: 8,
                      background: 'rgba(255,255,255,0.06)',
                      fontSize: 13,
                    }}
                  >
                    <span>{app.label}</span>
                    <input
                      type="checkbox"
                      checked={!isHidden}
                      onChange={(e) => {
                        const cur = settings.hiddenDesktopApps || [];
                        const next = e.target.checked
                          ? cur.filter((id) => id !== app.id)
                          : [...cur, app.id];
                        updateSettings({ hiddenDesktopApps: next });
                      }}
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* Menu de Contexto (Toque Longo no App) */}
      {ctxMenu && (() => {
        const isPinned = dockIds.includes(ctxMenu.appId);
        return (
          <div className="overlay-backdrop" onClick={() => setCtxMenu(null)}>
            <div
              className="qs-card"
              style={{ margin: 'auto', maxWidth: 290, gap: 8 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14 }}>{ctxMenu.label}</strong>
                <button type="button" className="yaru-btn" style={{ padding: '4px 7px' }} onClick={() => setCtxMenu(null)}>
                  <X size={13} />
                </button>
              </div>
              <button
                type="button"
                className="yaru-btn primary"
                onClick={() => {
                  const id = ctxMenu.appId;
                  setCtxMenu(null);
                  openApp(id);
                }}
              >
                Abrir Aplicativo
              </button>
              <button
                type="button"
                className="yaru-btn"
                onClick={() => {
                  const id = ctxMenu.appId;
                  setCtxMenu(null);
                  openInSplitView(id);
                }}
              >
                <Columns2 size={14} /> Abrir em Tela Dividida
              </button>
              <button
                type="button"
                className="yaru-btn"
                onClick={() => {
                  togglePinSystemApp(ctxMenu.appId);
                  setCtxMenu(null);
                }}
              >
                {isPinned ? <PinOff size={14} /> : <Pin size={14} />}
                {isPinned ? 'Desafixar do Dock' : 'Fixar no Dock'}
              </button>
              {desktopFolders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="yaru-btn"
                  onClick={() => {
                    toggleAppInFolder(f.id, ctxMenu.appId);
                    setCtxMenu(null);
                  }}
                >
                  <Folder size={14} color="#F97316" /> Adicionar à pasta "{f.name}"
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newFolderName.trim()) return;
                  createDesktopFolder(newFolderName, [ctxMenu.appId]);
                  setNewFolderName('');
                  setCtxMenu(null);
                }}
                style={{ display: 'flex', gap: 5 }}
              >
                <input
                  className="yaru-input"
                  placeholder="Nova pasta de apps..."
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  style={{ flex: 1, fontSize: 16 }}
                />
                <button type="submit" className="yaru-btn primary" style={{ padding: '5px 8px' }}>
                  <FolderPlus size={14} />
                </button>
              </form>
              <button
                type="button"
                className="yaru-btn"
                onClick={() => {
                  const cur = settings.hiddenDesktopApps || [];
                  if (!cur.includes(ctxMenu.appId)) {
                    updateSettings({ hiddenDesktopApps: [...cur, ctxMenu.appId] });
                  }
                  setCtxMenu(null);
                }}
              >
                <EyeOff size={14} /> Ocultar da Área de Trabalho
              </button>
            </div>
          </div>
        );
      })()}

      {/* Modal Pasta da Área de Trabalho */}
      {openFolderId && (() => {
        const folder = desktopFolders.find((f) => f.id === openFolderId);
        if (!folder) return null;
        return (
          <div className="overlay-backdrop" onClick={() => setOpenFolderId(null)}>
            <div className="qs-card" style={{ margin: 'auto', maxWidth: 330 }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Folder size={16} color="#F97316" /> {folder.name}
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '4px 8px' }}
                    onClick={() => {
                      deleteDesktopFolder(folder.id);
                      setOpenFolderId(null);
                    }}
                    title="Desfazer pasta"
                  >
                    <Trash2 size={13} color="#EF4444" />
                  </button>
                  <button type="button" className="yaru-btn" style={{ padding: '4px 8px' }} onClick={() => setOpenFolderId(null)}>
                    <X size={14} />
                  </button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                {folder.appIds.map((aid) => {
                  const app = APP_CATALOG.find((a) => a.id === aid);
                  if (!app) return null;
                  const Icon = app.icon;
                  return (
                    <button
                      key={aid}
                      type="button"
                      className="desktop-icon-btn"
                      onClick={() => {
                        setOpenFolderId(null);
                        openApp(aid);
                      }}
                    >
                      <div className="app-tile" style={{ width: 52, height: 52, background: app.bg }}>
                        <Icon size={22} color="#fff" />
                      </div>
                      <span className="desktop-icon-label">{app.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
