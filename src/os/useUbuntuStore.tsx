import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AppId,
  CustomInstalledApp,
  DesktopFolder,
  LiveActivityState,
  OpenAppWindow,
  SystemNotification,
  UbuntuSettings,
  WorkspaceId,
} from './types';
import {
  onNativeBrowserBookmark,
  onNativeBrowserDownload,
  onNativeBrowserInstallApp,
  openUrlNative,
} from './nativeBrowser';
import {
  captureNativeScreenshot,
  getDeviceStatus,
  type HapticStyle,
  setNativeBrightness,
  setNativeTorch,
  triggerNativeHaptic,
} from './nativeSystem';
import { createInitialVfs, ISO_DATA, mkdir, type VfsNode, writeFile } from './vfs';
import { loadVfsFromIndexedDb, saveVfsToIndexedDb } from './vfsStorage';

const VFS_KEY = 'ubuntu_mobile_vfs_v1';
const SETTINGS_KEY = 'ubuntu_mobile_settings_v1';
const EXTRA_PKGS_KEY = 'ubuntu_mobile_extra_pkgs_v1';
const CUSTOM_APPS_KEY = 'ubuntu_custom_apps_v1';
const CLIPBOARD_KEY = 'ubuntu_clipboard_v1';
const NOTIFICATION_KEY = 'ubuntu_notifications_v1';
const FOLDERS_KEY = 'ubuntu_desktop_folders_v1';

export type PowerStage = 'grub' | 'booting' | 'locked' | 'desktop';
export type BootTarget = 'desktop' | 'terminal' | 'installer';

export const YARU_ACCENTS = [
  { name: 'Laranja Ubuntu', color: '#E95420' },
  { name: 'Bark', color: '#787859' },
  { name: 'Sage', color: '#657B69' },
  { name: 'Olive', color: '#4B8501' },
  { name: 'Viridian', color: '#03875B' },
  { name: 'Prussian Green', color: '#308280' },
  { name: 'Azul', color: '#0073E5' },
  { name: 'Roxo Yaru', color: '#77216F' },
  { name: 'Magenta', color: '#B34CB3' },
  { name: 'Vermelho', color: '#DA3450' },
];

const APP_TITLES: Record<AppId, string> = {
  firefox: 'Chromium',
  installer: 'Instalar Ubuntu 26.04',
  docs: 'LibreOffice Docs',
  gallery: 'Galeria',
  ssh: 'SSH Remoto',
  rest: 'API Client',
  media: 'Player de Mídia',
  paint: 'Pintura',
  remote: 'PC Remoto',
  terminal: 'Terminal',
  files: 'Arquivos',
  editor: 'Editor de Código',
  vscode: 'Visual Studio Code',
  monitor: 'Monitor do Sistema',
  settings: 'Configurações',
  software: 'Central Ubuntu',
  calculator: 'Calculadora',
  notes: 'Notas Rápidas',
  systemd: 'Serviços & Firewall',
  clock: 'Relógio',
  weather: 'Clima',
  camera: 'Câmera & Áudio',
  devtools: 'DevTools Linux',
  webapp: 'Aplicativo Web',
  vault: 'Cofre de Senhas',
  tasks: 'Tarefas & Agenda',
  sqlstudio: 'SQLite Studio',
  converter: 'QR & Conversor',
  docker: 'Docker Manager',
  ai: 'IA Ubuntu',
  nettools: 'NetTools',
  games: 'Jogos Ubuntu',
  automations: 'Automações',
  wallet: 'Ubuntu Wallet',
  habits: 'Hábitos & Foco',
  reader: 'Leitor eBook',
  contacts: 'Contatos',
  sensors: 'Sensores',
  rss: 'Notícias RSS',
  scripthub: 'Ubuntu Hub',
};

const DEFAULT_SETTINGS: UbuntuSettings = {
  userName: 'ubuntu',
  hostname: 'ubuntu-mobile',
  theme: 'dark',
  accentColor: '#E95420',
  wallpaperId: ISO_DATA.wallpapers[0]?.id || 'resolute-dark',
  brightness: 100,
  lockPin: null,
  compilerMode: 'auto',
  customCompilerUrl: '',
  showGrubMenu: true,
  isSystemInstalled: false,
  systemLanguage: 'pt-BR',
  customWallpaperSrc: null,
  showDesktopWidget: true,
  hiddenDesktopApps: [],
  codeFontSize: 13,
  hapticsEnabled: true,
};

interface UbuntuContextValue {
  stage: PowerStage;
  setStage: (s: PowerStage) => void;
  bootTarget: BootTarget;
  setBootTarget: (t: BootTarget) => void;
  vfs: VfsNode;
  setVfs: React.Dispatch<React.SetStateAction<VfsNode>>;
  cwd: string;
  setCwd: React.Dispatch<React.SetStateAction<string>>;
  settings: UbuntuSettings;
  updateSettings: (next: Partial<UbuntuSettings>) => void;
  installedExtra: string[];
  setInstalledExtra: React.Dispatch<React.SetStateAction<string[]>>;
  isVsCodeInstalled: boolean;
  installVsCode: () => void;
  uninstallVsCode: () => void;
  windows: OpenAppWindow[];
  activeWindowId: string | null;
  splitWindowId: string | null;
  setSplitWindowId: React.Dispatch<React.SetStateAction<string | null>>;
  toggleSplitView: () => void;
  overviewOpen: boolean;
  setOverviewOpen: React.Dispatch<React.SetStateAction<boolean>>;
  drawerOpen: boolean;
  setDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  quickSettingsOpen: boolean;
  setQuickSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  openApp: (appId: AppId, filePath?: string) => void;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  minimizeAll: () => void;
  rebootSystem: () => void;
  resetFileSystem: () => void;
  uptimeSec: number;
  terminalOpenCount: number;
  toast: string | null;
  showToast: (msg: string) => void;
  customApps: CustomInstalledApp[];
  installCustomApp: (
    spec: Omit<CustomInstalledApp, 'id' | 'installedAt'> & { id?: string },
  ) => CustomInstalledApp;
  uninstallCustomApp: (idOrName: string) => void;
  togglePinCustomApp: (id: string) => void;
  launchCustomApp: (app: CustomInstalledApp) => void;
  activeWorkspace: WorkspaceId;
  setActiveWorkspace: (ws: WorkspaceId) => void;
  clipboardHistory: string[];
  copyToClipboard: (text: string) => void;
  clearClipboardHistory: () => void;
  deviceBattery: { level: number | null; isCharging: boolean };
  torchOn: boolean;
  toggleTorch: () => Promise<void>;
  triggerHaptic: (style?: HapticStyle) => void;
  notifications: SystemNotification[];
  pushNotification: (title: string, body: string, kind?: SystemNotification['kind']) => void;
  clearNotifications: () => void;
  togglePinSystemApp: (appId: AppId) => void;
  desktopFolders: DesktopFolder[];
  createDesktopFolder: (name: string, appIds?: AppId[]) => void;
  deleteDesktopFolder: (id: string) => void;
  toggleAppInFolder: (folderId: string, appId: AppId) => void;
  openInSplitView: (appId: AppId) => void;
  liveActivity: LiveActivityState | null;
  setLiveActivity: React.Dispatch<React.SetStateAction<LiveActivityState | null>>;
  guestMode: boolean;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  applySystemProfile: (profile: NonNullable<UbuntuSettings['activeProfile']>) => void;
  takeSystemScreenshot: () => Promise<void>;
}

const UbuntuContext = createContext<UbuntuContextValue | null>(null);

function loadVfs(): VfsNode {
  try {
    const raw = localStorage.getItem(VFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as VfsNode;
      if (parsed && parsed.type === 'dir' && parsed.children) return parsed;
    }
  } catch {
    // ignora
  }
  return createInitialVfs();
}

function loadSettings(): UbuntuSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // ignora
  }
  return DEFAULT_SETTINGS;
}

function loadExtraPkgs(): string[] {
  try {
    const raw = localStorage.getItem(EXTRA_PKGS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignora
  }
  return [];
}

function loadCustomApps(): CustomInstalledApp[] {
  try {
    const raw = localStorage.getItem(CUSTOM_APPS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CustomInstalledApp[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignora
  }
  return [];
}

function loadClipboard(): string[] {
  try {
    const raw = localStorage.getItem(CLIPBOARD_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as string[];
      if (Array.isArray(parsed)) return parsed.slice(0, 20);
    }
  } catch {}
  return [];
}

function loadNotifications(): SystemNotification[] {
  try {
    const raw = localStorage.getItem(NOTIFICATION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SystemNotification[];
      if (Array.isArray(parsed)) return parsed.slice(0, 30);
    }
  } catch {}
  return [];
}

function loadFolders(): DesktopFolder[] {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DesktopFolder[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function UbuntuProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<UbuntuSettings>(loadSettings);
  const [stage, setStage] = useState<PowerStage>(() =>
    settings.showGrubMenu ? 'grub' : 'booting',
  );
  const [bootTarget, setBootTarget] = useState<BootTarget>('desktop');
  const [vfs, setVfs] = useState<VfsNode>(loadVfs);
  const [cwd, setCwd] = useState<string>('/home/ubuntu');
  const [installedExtra, setInstalledExtra] = useState<string[]>(loadExtraPkgs);
  const [customApps, setCustomApps] = useState<CustomInstalledApp[]>(loadCustomApps);
  const [windows, setWindows] = useState<OpenAppWindow[]>([]);
  const [activeWindowId, setActiveWindowId] = useState<string | null>(null);
  const [splitWindowId, setSplitWindowId] = useState<string | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [uptimeSec, setUptimeSec] = useState(1);
  const [activeWorkspace, setActiveWorkspaceState] = useState<WorkspaceId>(1);
  const [clipboardHistory, setClipboardHistory] = useState<string[]>(loadClipboard);
  const [notifications, setNotifications] = useState<SystemNotification[]>(loadNotifications);
  const [desktopFolders, setDesktopFolders] = useState<DesktopFolder[]>(loadFolders);
  const [liveActivity, setLiveActivity] = useState<LiveActivityState | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [deviceBattery, setDeviceBattery] = useState<{ level: number | null; isCharging: boolean }>({
    level: null,
    isCharging: false,
  });
  const [torchOn, setTorchOn] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const vfsHydratedRef = useRef(false);
  const guestSnapshotRef = useRef<{ vfs: VfsNode; userName: string; windows: OpenAppWindow[] } | null>(null);

  const pushNotification = useCallback(
    (title: string, body: string, kind: SystemNotification['kind'] = 'info') => {
      const now = Date.now();
      setNotifications((prev) => {
        if (prev[0] && prev[0].body === body && now - prev[0].createdAt < 2000) {
          return prev;
        }
        return [
          { id: `notif_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`, title, body, createdAt: now, kind },
          ...prev,
        ].slice(0, 30);
      });
    },
    [],
  );

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const showToast = useCallback(
    (msg: string) => {
      pushNotification('Ubuntu 26.04', msg, 'info');
      if (settings.dndEnabled) return;
      setToast(msg);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 2800);
    },
    [pushNotification, settings.dndEnabled],
  );

  useEffect(() => {
    const timer = window.setInterval(() => setUptimeSec((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    void loadVfsFromIndexedDb().then((stored) => {
      if (!active || vfsHydratedRef.current) return;
      vfsHydratedRef.current = true;
      if (stored) {
        setVfs(stored);
      } else {
        void saveVfsToIndexedDb(vfs);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (guestMode) return;
    vfsHydratedRef.current = true;
    void saveVfsToIndexedDb(vfs);
    try {
      const json = JSON.stringify(vfs);
      if (json.length < 3_500_000) {
        localStorage.setItem(VFS_KEY, json);
      }
    } catch {}
  }, [vfs, guestMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    document.documentElement.style.setProperty('--yaru-accent', settings.accentColor);
    if (guestMode) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {}
  }, [settings, guestMode]);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(EXTRA_PKGS_KEY, JSON.stringify(installedExtra));
    } catch {}
  }, [installedExtra, guestMode]);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(CUSTOM_APPS_KEY, JSON.stringify(customApps));
    } catch {}
  }, [customApps, guestMode]);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(clipboardHistory));
    } catch {}
  }, [clipboardHistory, guestMode]);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(NOTIFICATION_KEY, JSON.stringify(notifications));
    } catch {}
  }, [notifications, guestMode]);

  useEffect(() => {
    if (guestMode) return;
    try {
      localStorage.setItem(FOLDERS_KEY, JSON.stringify(desktopFolders));
    } catch {}
  }, [desktopFolders, guestMode]);

  const copyToClipboard = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setClipboardHistory((prev) => [clean, ...prev.filter((x) => x !== clean)].slice(0, 20));
      try {
        void navigator.clipboard?.writeText(clean);
      } catch {}
      showToast('Copiado para a Área de Transferência');
    },
    [showToast],
  );

  const clearClipboardHistory = useCallback(() => {
    setClipboardHistory([]);
    showToast('Histórico do Clipboard limpo');
  }, [showToast]);

  const updateSettings = useCallback((next: Partial<UbuntuSettings>) => {
    setSettings((prev) => ({ ...prev, ...next }));
    if (typeof next.brightness === 'number') {
      void setNativeBrightness(next.brightness);
    }
  }, []);

  const triggerHaptic = useCallback(
    (style: HapticStyle = 'light') => {
      if (settings.hapticsEnabled === false) return;
      triggerNativeHaptic(style);
    },
    [settings.hapticsEnabled],
  );

  const toggleTorch = useCallback(async () => {
    const next = !torchOn;
    const res = await setNativeTorch(next);
    if (!res.available) {
      showToast('Lanterna disponível no dispositivo físico.');
      return;
    }
    setTorchOn(res.enabled);
    triggerHaptic('medium');
  }, [torchOn, showToast, triggerHaptic]);

  useEffect(() => {
    let active = true;
    const refreshStatus = async () => {
      const st = await getDeviceStatus();
      if (!active) return;
      setDeviceBattery({ level: st.batteryLevel, isCharging: st.isCharging });
      setTorchOn(st.torchOn);
    };
    void refreshStatus();
    const id = window.setInterval(refreshStatus, 15_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  const setActiveWorkspace = useCallback(
    (ws: WorkspaceId) => {
      triggerHaptic();
      setActiveWorkspaceState(ws);
      setSplitWindowId(null);
      setOverviewOpen(false);
      const inWs = windows.filter((w) => (w.workspace ?? 1) === ws);
      setActiveWindowId(inWs[inWs.length - 1]?.id ?? null);
    },
    [windows, triggerHaptic],
  );

  const openApp = useCallback(
    (appId: AppId, filePath?: string) => {
      triggerHaptic();
      setOverviewOpen(false);
      setDrawerOpen(false);
      setQuickSettingsOpen(false);

      setWindows((prev) => {
        const existing = prev.find(
          (w) => w.appId === appId && (appId !== 'webapp' || w.filePath === filePath),
        );
        if (existing) {
          const updated = prev.map((w) =>
            w.id === existing.id
              ? { ...w, filePath: filePath ?? w.filePath, workspace: activeWorkspace }
              : w,
          );
          setActiveWindowId(existing.id);
          return updated;
        }
        const id = `win_${appId}_${Date.now().toString(36)}`;
        const win: OpenAppWindow = {
          id,
          appId,
          title: APP_TITLES[appId],
          openedAt: Date.now(),
          filePath,
          workspace: activeWorkspace,
        };
        setActiveWindowId(id);
        return [...prev, win];
      });
    },
    [activeWorkspace, triggerHaptic],
  );

  const closeWindow = useCallback((id: string) => {
    setWindows((prev) => {
      const next = prev.filter((w) => w.id !== id);
      setActiveWindowId((cur) => (cur === id ? (next[next.length - 1]?.id ?? null) : cur));
      setSplitWindowId((cur) => (cur === id ? null : cur));
      return next;
    });
  }, []);

  const toggleSplitView = useCallback(() => {
    setSplitWindowId((cur) => {
      if (cur) return null;
      const other = [...windows]
        .reverse()
        .find((w) => w.id !== activeWindowId && (w.workspace ?? 1) === activeWorkspace);
      return other ? other.id : null;
    });
  }, [windows, activeWindowId, activeWorkspace]);

  const focusWindow = useCallback(
    (id: string) => {
      const target = windows.find((w) => w.id === id);
      if (target && (target.workspace ?? 1) !== activeWorkspace) {
        setActiveWorkspaceState(target.workspace ?? 1);
      }
      setActiveWindowId(id);
      setOverviewOpen(false);
      setDrawerOpen(false);
      setQuickSettingsOpen(false);
    },
    [windows, activeWorkspace],
  );

  const minimizeAll = useCallback(() => {
    setActiveWindowId(null);
    setSplitWindowId(null);
    setOverviewOpen(false);
    setDrawerOpen(false);
    setQuickSettingsOpen(false);
  }, []);

  const rebootSystem = useCallback(() => {
    setWindows([]);
    setActiveWindowId(null);
    setSplitWindowId(null);
    setOverviewOpen(false);
    setDrawerOpen(false);
    setQuickSettingsOpen(false);
    setUptimeSec(1);
    setStage(settings.showGrubMenu ? 'grub' : 'booting');
  }, [settings.showGrubMenu]);

  const resetFileSystem = useCallback(() => {
    setVfs(createInitialVfs());
    setCwd('/home/ubuntu');
    setInstalledExtra([]);
  }, []);

  const isVsCodeInstalled = useMemo(
    () => installedExtra.includes('code') || installedExtra.includes('vscode'),
    [installedExtra],
  );

  const installVsCode = useCallback(() => {
    setInstalledExtra((prev) =>
      prev.includes('code') ? prev : ['code', ...prev.filter((p) => p !== 'vscode')],
    );
  }, []);

  const uninstallVsCode = useCallback(() => {
    setInstalledExtra((prev) => prev.filter((p) => p !== 'code' && p !== 'vscode'));
    setWindows((prev) => {
      const next = prev.filter((w) => w.appId !== 'vscode');
      setActiveWindowId((cur) => {
        if (!cur) return null;
        return next.some((w) => w.id === cur) ? cur : (next[next.length - 1]?.id ?? null);
      });
      return next;
    });
  }, []);

  const installCustomApp = useCallback(
    (spec: Omit<CustomInstalledApp, 'id' | 'installedAt'> & { id?: string }): CustomInstalledApp => {
      const slugBase = spec.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'app';
      const created: CustomInstalledApp = {
        ...spec,
        id: spec.id || `app_${slugBase}_${Date.now().toString(36)}`,
        installedAt: Date.now(),
      };
      setCustomApps((prev) => {
        const filtered = prev.filter(
          (a) =>
            a.id !== created.id &&
            a.target.toLowerCase() !== created.target.toLowerCase(),
        );
        return [created, ...filtered];
      });
      showToast(`${created.emoji} ${created.name} instalado no Ubuntu!`);
      return created;
    },
    [showToast],
  );

  useEffect(() => {
    const unsubDownload = onNativeBrowserDownload((ev) => {
      try {
        const safeName = (ev.name || 'download.bin').replace(/[\\/]/g, '_');
        const dest = `/home/ubuntu/Downloads/${safeName}`;
        const isText = /\.(txt|json|md|html?|css|js|ts|py|sh|csv|xml|svg|yml|yaml|ini|conf|log)$/i.test(safeName);
        let content: string;
        if (isText) {
          const bin = atob(ev.base64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          content = new TextDecoder().decode(bytes);
        } else {
          const mime = ev.mimeType || 'application/octet-stream';
          content = `data:${mime};base64,${ev.base64}`;
        }
        setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Downloads', true), dest, content, false));
        showToast(`Baixado em ~/Downloads/${safeName}`);
      } catch {
        showToast('Falha ao salvar download no VFS.');
      }
    });

    const unsubInstall = onNativeBrowserInstallApp((ev) => {
      if (!ev.url) return;
      installCustomApp({
        name: ev.title || 'Web App',
        description: ev.url,
        category: 'tools',
        kind: 'url',
        target: ev.url,
        openMode: 'native',
        color: '#E95420',
        emoji: '🌐',
        pinnedToDock: false,
      });
    });

    const unsubBookmark = onNativeBrowserBookmark((ev) => {
      if (!ev.url) return;
      try {
        const key = 'ubuntu_chromium_bookmarks_v1';
        const raw = localStorage.getItem(key);
        const cur = raw ? (JSON.parse(raw) as { title: string; url: string; emoji?: string }[]) : [];
        const next = [
          { title: ev.title || ev.url, url: ev.url, emoji: '★' },
          ...cur.filter((b) => b.url !== ev.url),
        ];
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      showToast(`Favorito salvo: ${ev.title || ev.url}`);
    });

    return () => {
      unsubDownload();
      unsubInstall();
      unsubBookmark();
    };
  }, [installCustomApp, showToast]);

  const uninstallCustomApp = useCallback(
    (idOrName: string) => {
      const q = idOrName.trim().toLowerCase();
      setCustomApps((prev) => {
        const removed = prev.find(
          (a) => a.id.toLowerCase() === q || a.name.toLowerCase() === q,
        );
        if (removed) {
          setWindows((ws) => ws.filter((w) => !(w.appId === 'webapp' && w.filePath === removed.id)));
          showToast(`${removed.name} removido.`);
        }
        return prev.filter((a) => a.id.toLowerCase() !== q && a.name.toLowerCase() !== q);
      });
    },
    [showToast],
  );

  const togglePinCustomApp = useCallback((id: string) => {
    setCustomApps((prev) =>
      prev.map((a) => (a.id === id ? { ...a, pinnedToDock: !a.pinnedToDock } : a)),
    );
  }, []);

  const togglePinSystemApp = useCallback(
    (appId: AppId) => {
      const defaults: AppId[] = ['firefox', 'files', 'terminal', 'editor', 'software'];
      const current = settings.pinnedDockApps?.length ? settings.pinnedDockApps : defaults;
      const exists = current.includes(appId);
      const next = exists
        ? current.filter((id) => id !== appId)
        : [...current, appId].slice(0, 6);
      updateSettings({ pinnedDockApps: next });
      showToast(exists ? 'Removido do Dock' : 'Fixado no Dock');
    },
    [settings.pinnedDockApps, updateSettings, showToast],
  );

  const createDesktopFolder = useCallback(
    (name: string, appIds: AppId[] = []) => {
      const clean = name.trim();
      if (!clean) return;
      const created: DesktopFolder = {
        id: `fld_${Date.now().toString(36)}`,
        name: clean,
        appIds,
      };
      setDesktopFolders((prev) => [...prev, created]);
      showToast(`Pasta "${clean}" criada`);
    },
    [showToast],
  );

  const deleteDesktopFolder = useCallback((id: string) => {
    setDesktopFolders((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const toggleAppInFolder = useCallback((folderId: string, appId: AppId) => {
    setDesktopFolders((prev) =>
      prev.map((f) => {
        if (f.id !== folderId) return f;
        const has = f.appIds.includes(appId);
        return { ...f, appIds: has ? f.appIds.filter((a) => a !== appId) : [...f.appIds, appId] };
      }),
    );
  }, []);

  const openInSplitView = useCallback(
    (appId: AppId) => {
      if (!activeWindowId) {
        openApp(appId);
        return;
      }
      triggerHaptic('medium');
      setOverviewOpen(false);
      setDrawerOpen(false);
      setQuickSettingsOpen(false);
      setWindows((prev) => {
        const existing = prev.find((w) => w.appId === appId);
        if (existing) {
          if (existing.id === activeWindowId) return prev;
          setSplitWindowId(existing.id);
          return prev.map((w) =>
            w.id === existing.id ? { ...w, workspace: activeWorkspace } : w,
          );
        }
        const id = `win_${appId}_${Date.now().toString(36)}`;
        const win: OpenAppWindow = {
          id,
          appId,
          title: APP_TITLES[appId],
          openedAt: Date.now(),
          workspace: activeWorkspace,
        };
        setSplitWindowId(id);
        return [...prev, win];
      });
    },
    [activeWindowId, activeWorkspace, openApp, triggerHaptic],
  );

  const applySystemProfile = useCallback(
    (profile: NonNullable<UbuntuSettings['activeProfile']>) => {
      triggerHaptic('light');
      switch (profile) {
        case 'focus':
          updateSettings({ activeProfile: 'focus', dndEnabled: true, nightLight: false, brightness: 85 });
          showToast('Perfil Foco ativo (Não Perturbe ON)');
          break;
        case 'night':
          updateSettings({ activeProfile: 'night', theme: 'dark', nightLight: true, brightness: 55, dndEnabled: true });
          showToast('Modo Noite ativo (Filtro Azul + Escuro)');
          break;
        case 'eco':
          updateSettings({ activeProfile: 'eco', theme: 'dark', brightness: 45, nightLight: false });
          showToast('Perfil Economia ativo (Brilho 45%)');
          break;
        case 'work':
          updateSettings({ activeProfile: 'work', dndEnabled: false, nightLight: false, brightness: 95 });
          showToast('Perfil Trabalho ativo');
          break;
        default:
          updateSettings({ activeProfile: 'normal', dndEnabled: false, nightLight: false, brightness: 100 });
          showToast('Perfil Normal restaurado');
          break;
      }
    },
    [triggerHaptic, updateSettings, showToast],
  );

  const enterGuestMode = useCallback(() => {
    if (guestMode) return;
    guestSnapshotRef.current = {
      vfs,
      userName: settings.userName,
      windows,
    };
    setGuestMode(true);
    setVfs(createInitialVfs());
    setWindows([]);
    setActiveWindowId(null);
    setSplitWindowId(null);
    setCwd('/home/ubuntu');
    setSettings((prev) => ({ ...prev, userName: 'convidado' }));
    setStage('desktop');
    showToast('Modo Convidado ativo — sessão isolada e temporária');
  }, [guestMode, vfs, settings.userName, windows, showToast]);

  const exitGuestMode = useCallback(() => {
    const snap = guestSnapshotRef.current;
    if (snap) {
      setVfs(snap.vfs);
      setWindows(snap.windows);
      setSettings((prev) => ({ ...prev, userName: snap.userName }));
      guestSnapshotRef.current = null;
    }
    setActiveWindowId(null);
    setSplitWindowId(null);
    setGuestMode(false);
    setStage('locked');
    showToast('Sessão Convidado encerrada e limpa.');
  }, [showToast]);

  const takeSystemScreenshot = useCallback(async () => {
    triggerHaptic('medium');
    setQuickSettingsOpen(false);
    await new Promise((r) => window.setTimeout(r, 120));
    let dataUrl = await captureNativeScreenshot();
    if (!dataUrl && typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 420;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 720, 420);
        g.addColorStop(0, '#300A24');
        g.addColorStop(1, '#111827');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 720, 420);
        ctx.fillStyle = '#E95420';
        ctx.fillRect(28, 28, 12, 364);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText('Ubuntu 26.04.1 LTS — Captura de Tela', 60, 82);
        ctx.fillStyle = '#CBD5E1';
        ctx.font = '18px monospace';
        ctx.fillText(`${settings.userName}@${settings.hostname} • ${new Date().toLocaleString('pt-BR')}`, 60, 128);
        ctx.fillText(`Janelas abertas: ${windows.map((w) => w.title).join(', ') || 'Área de Trabalho'}`, 60, 168);
        dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      }
    }
    if (!dataUrl) {
      showToast('Não foi possível capturar a tela.');
      return;
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dest = `/home/ubuntu/Imagens/Screenshots/screenshot_${stamp}.jpg`;
    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Imagens/Screenshots', true), dest, dataUrl, false));
    showToast(`Screenshot salva em Imagens/Screenshots`);
  }, [triggerHaptic, settings.userName, settings.hostname, windows, showToast]);

  const launchCustomApp = useCallback(
    (app: CustomInstalledApp) => {
      setOverviewOpen(false);
      setDrawerOpen(false);
      setQuickSettingsOpen(false);
      if (app.kind === 'url' && app.openMode === 'native') {
        void openUrlNative(app.target);
        showToast(`Abrindo ${app.name}...`);
        return;
      }
      openApp('webapp', app.id);
    },
    [openApp, showToast],
  );

  const value = useMemo<UbuntuContextValue>(
    () => ({
      stage,
      setStage,
      bootTarget,
      setBootTarget,
      vfs,
      setVfs,
      cwd,
      setCwd,
      settings,
      updateSettings,
      installedExtra,
      setInstalledExtra,
      isVsCodeInstalled,
      installVsCode,
      uninstallVsCode,
      windows,
      activeWindowId,
      splitWindowId,
      setSplitWindowId,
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
      resetFileSystem,
      uptimeSec,
      terminalOpenCount: windows.length,
      toast,
      showToast,
      customApps,
      installCustomApp,
      uninstallCustomApp,
      togglePinCustomApp,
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
      pushNotification,
      clearNotifications,
      togglePinSystemApp,
      desktopFolders,
      createDesktopFolder,
      deleteDesktopFolder,
      toggleAppInFolder,
      openInSplitView,
      liveActivity,
      setLiveActivity,
      guestMode,
      enterGuestMode,
      exitGuestMode,
      applySystemProfile,
      takeSystemScreenshot,
    }),
    [
      stage,
      bootTarget,
      vfs,
      cwd,
      settings,
      updateSettings,
      installedExtra,
      isVsCodeInstalled,
      installVsCode,
      uninstallVsCode,
      windows,
      activeWindowId,
      splitWindowId,
      setSplitWindowId,
      toggleSplitView,
      overviewOpen,
      drawerOpen,
      quickSettingsOpen,
      openApp,
      closeWindow,
      focusWindow,
      minimizeAll,
      rebootSystem,
      resetFileSystem,
      uptimeSec,
      toast,
      showToast,
      customApps,
      installCustomApp,
      uninstallCustomApp,
      togglePinCustomApp,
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
      pushNotification,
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
    ],
  );

  return React.createElement(UbuntuContext.Provider, { value }, children);
}

export function useUbuntu(): UbuntuContextValue {
  const ctx = useContext(UbuntuContext);
  if (!ctx) throw new Error('useUbuntu precisa estar dentro de UbuntuProvider');
  return ctx;
}
