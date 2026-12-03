import type { VfsNode } from './vfs';

export const BACKUP_STORAGE_KEYS = [
  'ubuntu_mobile_settings_v1',
  'ubuntu_mobile_extra_pkgs_v1',
  'ubuntu_custom_apps_v1',
  'ubuntu_chromium_bookmarks_v1',
  'ubuntu_tasks_v1',
  'ubuntu_alarms_v1',
  'ubuntu_vault_cipher_v1',
  'ubuntu_systemd_state_v1',
  'ubuntu_remote_pc_v1',
  'ubuntu_docker_containers_v1',
  'ubuntu_ai_config_v1',
  'ubuntu_ai_chats_v2',
  'ubuntu_clipboard_v1',
  'ubuntu_desktop_folders_v1',
  'ubuntu_notifications_v1',
  'ubuntu_terminal_snippets_v1',
  'ubuntu_automations_v1',
  'ubuntu_wallet_v1',
  'ubuntu_habits_v1',
  'ubuntu_contacts_v1',
  'ubuntu_rss_v1',
  'ubuntu_games_highscores_v1',
  'ubuntu_secret_files_cipher_v1',
];

export interface FullBackupPayload {
  version: 2;
  exportedAt: string;
  vfs: VfsNode;
  storage: Record<string, string>;
}

export function exportFullSystemBackup(vfs: VfsNode): string {
  const storage: Record<string, string> = {};
  if (typeof localStorage !== 'undefined') {
    for (const key of BACKUP_STORAGE_KEYS) {
      try {
        const val = localStorage.getItem(key);
        if (val !== null) storage[key] = val;
      } catch {
        // ignora chave inacessível
      }
    }
  }
  const payload: FullBackupPayload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    vfs,
    storage,
  };
  return JSON.stringify(payload, null, 2);
}

export function restoreFullSystemBackup(rawJson: string): { vfs: VfsNode; restoredKeys: number } {
  const parsed = JSON.parse(rawJson) as Partial<FullBackupPayload>;
  if (!parsed || parsed.vfs?.type !== 'dir' || !parsed.vfs.children) {
    throw new Error('Arquivo de backup inválido ou incompleto.');
  }
  let restoredKeys = 0;
  if (typeof localStorage !== 'undefined' && parsed.storage && typeof parsed.storage === 'object') {
    for (const [k, v] of Object.entries(parsed.storage)) {
      if (typeof v === 'string' && BACKUP_STORAGE_KEYS.includes(k)) {
        try {
          localStorage.setItem(k, v);
          restoredKeys++;
        } catch {
          // ignora erro de quota
        }
      }
    }
  }
  return { vfs: parsed.vfs, restoredKeys };
}
