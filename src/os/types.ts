export interface IsoPackage {
  name: string;
  version: string;
}

export interface IsoWallpaper {
  id: string;
  name: string;
  src: string;
}

export interface IsoData {
  releaseInfo: string;
  distroName: string;
  codename: string;
  sourceIso: string;
  isoSizeMB: number;
  squashfsInodes: number;
  kernelVersion: string;
  gnomeVersion: string;
  yaruVersion: string;
  bashVersion: string;
  pythonVersion: string;
  systemdVersion: string;
  glibcVersion: string;
  osReleaseText: string;
  totalPackages: number;
  packages: IsoPackage[];
  wallpapers: IsoWallpaper[];
}

export type AppId =
  | 'firefox'
  | 'installer'
  | 'docs'
  | 'gallery'
  | 'ssh'
  | 'rest'
  | 'media'
  | 'paint'
  | 'remote'
  | 'terminal'
  | 'files'
  | 'editor'
  | 'vscode'
  | 'monitor'
  | 'settings'
  | 'software'
  | 'calculator'
  | 'notes'
  | 'systemd'
  | 'clock'
  | 'weather'
  | 'camera'
  | 'devtools'
  | 'webapp'
  | 'vault'
  | 'tasks'
  | 'sqlstudio'
  | 'converter'
  | 'docker'
  | 'ai'
  | 'nettools'
  | 'games'
  | 'automations'
  | 'wallet'
  | 'habits'
  | 'reader'
  | 'contacts'
  | 'sensors'
  | 'rss'
  | 'scripthub';

export type WorkspaceId = 1 | 2 | 3;

export type DashboardWidgetId = 'clock' | 'weather' | 'hardware' | 'notes' | 'remote' | 'music';

export interface LiveActivityState {
  kind: 'timer' | 'music' | 'recording' | 'remote';
  label: string;
  appId: AppId;
}

export type CustomAppCategory = 'social' | 'media' | 'ai' | 'dev' | 'tools' | 'shop' | 'local';

export interface CustomInstalledApp {
  id: string;
  name: string;
  description: string;
  category: CustomAppCategory;
  kind: 'url' | 'localHtml';
  target: string;
  openMode: 'native' | 'embed';
  color: string;
  emoji: string;
  pinnedToDock?: boolean;
  installedAt: number;
}

export interface OpenAppWindow {
  id: string;
  appId: AppId;
  title: string;
  openedAt: number;
  filePath?: string;
  workspace?: WorkspaceId;
}

export interface DesktopFolder {
  id: string;
  name: string;
  appIds: AppId[];
  color?: string;
}

export interface SystemNotification {
  id: string;
  title: string;
  body: string;
  createdAt: number;
  kind?: 'info' | 'success' | 'warn';
}

export interface UbuntuSettings {
  userName: string;
  hostname: string;
  theme: 'dark' | 'light';
  accentColor: string;
  wallpaperId: string;
  brightness: number;
  lockPin: string | null;
  compilerMode: 'auto' | 'cloud' | 'local';
  customCompilerUrl: string;
  showGrubMenu: boolean;
  isSystemInstalled: boolean;
  systemLanguage: string;
  customWallpaperSrc: string | null;
  showDesktopWidget?: boolean;
  hiddenDesktopApps?: AppId[];
  codeFontSize?: number;
  hapticsEnabled?: boolean;
  pinnedDockApps?: AppId[];
  dndEnabled?: boolean;
  floatingWindowMode?: boolean;
  nightLight?: boolean;
  activeProfile?: 'normal' | 'focus' | 'night' | 'eco' | 'work';
  enabledWidgets?: DashboardWidgetId[];
}
