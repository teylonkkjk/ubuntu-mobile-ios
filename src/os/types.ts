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
  | 'devtools';

export interface OpenAppWindow {
  id: string;
  appId: AppId;
  title: string;
  openedAt: number;
  filePath?: string;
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
}
