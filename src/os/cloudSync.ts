import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { exportFullSystemBackup, restoreFullSystemBackup } from './fullBackup';
import { decryptVault, encryptVault } from './vaultCrypto';
import type { VfsNode } from './vfs';

const CLOUD_SYNC_KEY = 'ubuntu_cloud_sync_v1';
const GIST_FILENAME = 'ubuntu-2604-mobile-backup.enc.json';

export interface CloudSyncConfig {
  token: string;
  gistId: string;
  lastSyncAt?: number;
}

export function loadCloudSyncConfig(): CloudSyncConfig {
  try {
    if (typeof localStorage === 'undefined') return { token: '', gistId: '' };
    const raw = localStorage.getItem(CLOUD_SYNC_KEY);
    if (raw) {
      return { token: '', gistId: '', ...JSON.parse(raw) };
    }
  } catch {}
  return { token: '', gistId: '' };
}

export function saveCloudSyncConfig(cfg: CloudSyncConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CLOUD_SYNC_KEY, JSON.stringify(cfg));
    }
  } catch {}
}

export async function encodeEncryptedBackup(vfs: VfsNode, passphrase: string): Promise<string> {
  const backupJson = exportFullSystemBackup(vfs);
  return encryptVault(
    [
      {
        id: 'ubuntu_full_backup',
        title: 'Ubuntu 26.04 Mobile Backup',
        username: 'ubuntu',
        password: backupJson,
        updatedAt: Date.now(),
      },
    ],
    passphrase,
  );
}

export async function decodeEncryptedBackup(
  cipherJson: string,
  passphrase: string,
): Promise<{ vfs: VfsNode; restoredKeys: number }> {
  const entries = await decryptVault(cipherJson, passphrase);
  const rawBackup = entries[0]?.password;
  if (!rawBackup) throw new Error('Backup descriptografado inválido ou vazio.');
  return restoreFullSystemBackup(rawBackup);
}

async function gistRequest(
  url: string,
  method: 'GET' | 'POST' | 'PATCH',
  token: string,
  body?: unknown,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
  };
  if (body) headers['Content-Type'] = 'application/json';

  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.request({
      method,
      url,
      headers,
      data: body,
      connectTimeout: 8000,
      readTimeout: 25000,
    });
    const parsed = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    return { ok: res.status >= 200 && res.status < 300, status: res.status, data: parsed };
  }

  const resp = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const txt = await resp.text();
  let parsed: unknown = txt;
  try {
    parsed = JSON.parse(txt);
  } catch {}
  return { ok: resp.ok, status: resp.status, data: parsed };
}

export async function uploadEncryptedBackupToGist(opts: {
  token: string;
  passphrase: string;
  gistId?: string;
  vfs: VfsNode;
}): Promise<{ gistId: string; url: string; bytes: number }> {
  if (!opts.token.trim()) throw new Error('Informe seu GitHub Token (escopo gist).');
  if (!opts.passphrase.trim()) throw new Error('Informe uma senha para criptografar o backup.');

  const cipherText = await encodeEncryptedBackup(opts.vfs, opts.passphrase.trim());
  const cleanGistId = opts.gistId?.trim() || '';
  const url = cleanGistId
    ? `https://api.github.com/gists/${encodeURIComponent(cleanGistId)}`
    : 'https://api.github.com/gists';

  const res = await gistRequest(url, cleanGistId ? 'PATCH' : 'POST', opts.token, {
    description: 'Ubuntu 26.04 Mobile Encrypted System Backup',
    public: false,
    files: {
      [GIST_FILENAME]: {
        content: cipherText,
      },
    },
  });

  if (!res.ok) {
    throw new Error(`Erro GitHub Gist HTTP ${res.status}`);
  }
  const d = res.data as { id?: string; html_url?: string };
  if (!d.id) throw new Error('Resposta do GitHub sem ID do Gist.');
  return {
    gistId: d.id,
    url: d.html_url || `https://gist.github.com/${d.id}`,
    bytes: cipherText.length,
  };
}

export async function downloadEncryptedBackupFromGist(opts: {
  token: string;
  passphrase: string;
  gistId: string;
}): Promise<{ vfs: VfsNode; restoredKeys: number }> {
  if (!opts.token.trim()) throw new Error('Informe seu GitHub Token.');
  if (!opts.gistId.trim()) throw new Error('Informe o ID do Gist para restaurar.');
  if (!opts.passphrase.trim()) throw new Error('Informe a senha de descriptografia.');

  const url = `https://api.github.com/gists/${encodeURIComponent(opts.gistId.trim())}`;
  const res = await gistRequest(url, 'GET', opts.token);
  if (!res.ok) throw new Error(`Erro ao baixar Gist HTTP ${res.status}`);

  const d = res.data as {
    files?: Record<string, { content?: string; raw_url?: string }>;
  };
  const fileObj = d.files?.[GIST_FILENAME] || Object.values(d.files || {})[0];
  let content = fileObj?.content || '';
  if (!content && fileObj?.raw_url) {
    const rawRes = await gistRequest(fileObj.raw_url, 'GET', opts.token);
    content = typeof rawRes.data === 'string' ? rawRes.data : JSON.stringify(rawRes.data);
  }
  if (!content) throw new Error('Arquivo de backup não encontrado dentro do Gist.');
  return decodeEncryptedBackup(content, opts.passphrase.trim());
}
