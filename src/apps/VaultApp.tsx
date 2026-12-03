import {
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, readFile, removeNode, writeFile } from '../os/vfs';
import { decryptVault, encryptVault, generateStrongPassword, type VaultEntry } from '../os/vaultCrypto';

const VAULT_CIPHER_KEY = 'ubuntu_vault_cipher_v1';
const SECRET_FILES_CIPHER_KEY = 'ubuntu_secret_files_cipher_v1';

export function VaultApp() {
  const { vfs, setVfs, copyToClipboard, showToast } = useUbuntu();
  const [hasVault, setHasVault] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(VAULT_CIPHER_KEY));
    } catch {
      return false;
    }
  });
  const [unlocked, setUnlocked] = useState(false);
  const [vaultTab, setVaultTab] = useState<'passwords' | 'files'>('passwords');
  const [masterPass, setMasterPass] = useState('');
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [secretFiles, setSecretFiles] = useState<VaultEntry[]>([]);
  const [previewSecret, setPreviewSecret] = useState<VaultEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [vfsPickPath, setVfsPickPath] = useState('');
  const secretImportRef = useRef<HTMLInputElement | null>(null);

  // Nova credencial
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(() => generateStrongPassword(16));
  const [url, setUrl] = useState('');

  const candidateVfsFiles = useMemo(() => {
    return findNodes(vfs, '/home/ubuntu')
      .filter((p) => !p.includes('/.config/') && readFile(vfs, p) !== null)
      .slice(0, 40);
  }, [vfs]);

  const persist = async (nextEntries: VaultEntry[], pass: string) => {
    const cipher = await encryptVault(nextEntries, pass);
    localStorage.setItem(VAULT_CIPHER_KEY, cipher);
    setHasVault(true);
    setEntries(nextEntries);
  };

  const persistSecrets = async (nextSecrets: VaultEntry[], pass: string) => {
    const cipher = await encryptVault(nextSecrets, pass);
    localStorage.setItem(SECRET_FILES_CIPHER_KEY, cipher);
    setSecretFiles(nextSecrets);
  };

  const handleUnlockOrCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (masterPass.length < 4) {
      setError('Use uma senha mestra com pelo menos 4 caracteres.');
      return;
    }
    try {
      const existing = localStorage.getItem(VAULT_CIPHER_KEY);
      if (existing) {
        const dec = await decryptVault(existing, masterPass);
        setEntries(dec);
      } else {
        await persist([], masterPass);
      }
      const secExisting = localStorage.getItem(SECRET_FILES_CIPHER_KEY);
      if (secExisting) {
        try {
          setSecretFiles(await decryptVault(secExisting, masterPass));
        } catch {
          setSecretFiles([]);
        }
      } else {
        setSecretFiles([]);
      }
      setUnlocked(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !password.trim()) return;
    const next: VaultEntry[] = [
      {
        id: `v_${Date.now().toString(36)}`,
        title: title.trim(),
        username: username.trim(),
        password,
        url: url.trim() || undefined,
        updatedAt: Date.now(),
      },
      ...entries,
    ];
    await persist(next, masterPass);
    setTitle('');
    setUsername('');
    setPassword(generateStrongPassword(16));
    setUrl('');
    setShowAdd(false);
    showToast('Credencial salva com AES-256!');
  };

  const hideVfsFileIntoVault = async () => {
    const target = vfsPickPath || candidateVfsFiles[0];
    if (!target) return;
    const content = readFile(vfs, target);
    if (content === null) return;
    const fileName = target.split('/').pop() || 'secreto.dat';
    const nextItem: VaultEntry = {
      id: `sec_${Date.now().toString(36)}`,
      title: fileName,
      username: target,
      password: content,
      updatedAt: Date.now(),
    };
    await persistSecrets([nextItem, ...secretFiles], masterPass);
    setVfs((prev) => removeNode(prev, target, true));
    showToast(`"${fileName}" ocultado e criptografado no Cofre!`);
  };

  const handleImportSecretFile = (filesList: FileList | null) => {
    const file = filesList?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      showToast('Limite máximo de 6 MB para arquivos secretos.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const val = typeof reader.result === 'string' ? reader.result : '';
      const nextItem: VaultEntry = {
        id: `sec_${Date.now().toString(36)}`,
        title: file.name,
        username: '/home/ubuntu/Downloads',
        password: val,
        updatedAt: Date.now(),
      };
      void persistSecrets([nextItem, ...secretFiles], masterPass).then(() => {
        showToast(`"${file.name}" importado direto para o Cofre AES-256!`);
      });
    };
    if (/^(image\/|application\/pdf)/.test(file.type) || /\.(png|jpe?g|webp|gif|pdf)$/i.test(file.name)) {
      reader.readAsDataURL(file);
    } else {
      reader.readAsText(file);
    }
  };

  const handleDelete = async (id: string) => {
    const next = entries.filter((e) => e.id !== id);
    await persist(next, masterPass);
    showToast('Credencial removida do cofre.');
  };

  const handleLock = () => {
    setUnlocked(false);
    setEntries([]);
    setSecretFiles([]);
    setPreviewSecret(null);
    setMasterPass('');
    setRevealedIds({});
  };

  if (!unlocked) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18 }}>
        <form
          onSubmit={(e) => void handleUnlockOrCreate(e)}
          className="yaru-card"
          style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 12, padding: 18 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, background: 'linear-gradient(135deg, #10B981, #047857)', display: 'grid', placeItems: 'center' }}>
              <KeyRound size={22} color="#fff" />
            </div>
            <div>
              <strong style={{ fontSize: 15 }}>Cofre Secreto (AES-256)</strong>
              <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>
                {hasVault ? 'Senhas e fotos/arquivos ocultos criptografados' : 'Crie sua senha mestra criptografada'}
              </div>
            </div>
          </div>

          <input
            type="password"
            className="yaru-input"
            style={{ fontSize: 16 }}
            placeholder="Senha mestra..."
            value={masterPass}
            onChange={(e) => setMasterPass(e.target.value)}
          />
          {error && <div style={{ color: '#F87171', fontSize: 12 }}>{error}</div>}
          <button type="submit" className="yaru-btn primary">
            <Unlock size={14} /> {hasVault ? 'Desbloquear Cofre' : 'Criar Cofre Seguro'}
          </button>
        </form>
      </div>
    );
  }

  const filtered = entries.filter((item) => {
    const q = query.trim().toLowerCase();
    return !q || item.title.toLowerCase().includes(q) || item.username.toLowerCase().includes(q);
  });

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 9 }}>
      <input
        ref={secretImportRef}
        type="file"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleImportSecretFile(e.target.files);
          e.target.value = '';
        }}
      />

      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" className={`yaru-btn ${vaultTab === 'passwords' ? 'primary' : ''}`} style={{ flex: 1, fontSize: 12 }} onClick={() => setVaultTab('passwords')}>
          <KeyRound size={13} /> Senhas ({entries.length})
        </button>
        <button type="button" className={`yaru-btn ${vaultTab === 'files' ? 'primary' : ''}`} style={{ flex: 1, fontSize: 12 }} onClick={() => setVaultTab('files')}>
          <Shield size={13} /> Fotos/Arqs Secretos ({secretFiles.length})
        </button>
        <button type="button" className="yaru-btn" onClick={handleLock} title="Bloquear Cofre">
          <Lock size={14} />
        </button>
      </div>

      {vaultTab === 'passwords' ? (
        <>
          <div style={{ display: 'flex', gap: 6 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={15} color="var(--yaru-text-dim)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                className="yaru-input"
                style={{ paddingLeft: 32, fontSize: 16 }}
                placeholder="Buscar no cofre..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button type="button" className="yaru-btn primary" onClick={() => setShowAdd((v) => !v)}>
              <Plus size={14} /> Nova
            </button>
          </div>

          {showAdd && (
            <form onSubmit={(e) => void handleAddEntry(e)} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <input className="yaru-input" style={{ fontSize: 16 }} placeholder="Título (ex: GitHub, Banco)" value={title} onChange={(e) => setTitle(e.target.value)} />
              <input className="yaru-input" style={{ fontSize: 16 }} placeholder="Usuário ou E-mail" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="off" />
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="yaru-input mono" style={{ flex: 1, fontSize: 16 }} placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="yaru-btn" onClick={() => setPassword(generateStrongPassword(16))} title="Gerar senha forte">
                  <RefreshCw size={14} />
                </button>
              </div>
              <input className="yaru-input" style={{ fontSize: 16 }} placeholder="URL (opcional)" value={url} onChange={(e) => setUrl(e.target.value)} autoCapitalize="off" />
              <button type="submit" className="yaru-btn primary">Salvar Criptografado</button>
            </form>
          )}

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
            {filtered.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--yaru-text-dim)', padding: 24, fontSize: 13 }}>
                Nenhuma credencial salva. Toque em "+ Nova" para adicionar.
              </div>
            ) : (
              filtered.map((item) => {
                const open = Boolean(revealedIds[item.id]);
                return (
                  <div key={item.id} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <strong style={{ fontSize: 14 }}>{item.title}</strong>
                        {item.username && <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>{item.username}</div>}
                      </div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button type="button" className="yaru-btn" style={{ padding: '4px 7px' }} onClick={() => setRevealedIds((p) => ({ ...p, [item.id]: !p[item.id] }))}>
                          {open ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        <button type="button" className="yaru-btn primary" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => copyToClipboard(item.password)}>
                          <Copy size={12} /> Senha
                        </button>
                        <button type="button" className="yaru-btn" style={{ padding: '4px 7px' }} onClick={() => void handleDelete(item.id)}>
                          <Trash2 size={13} color="#EF4444" />
                        </button>
                      </div>
                    </div>
                    <div className="mono" style={{ fontSize: 12, background: '#0B0B10', padding: '5px 8px', borderRadius: 7 }}>
                      {open ? item.password : '••••••••••••••••'}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <select
                className="yaru-input"
                style={{ flex: 1, fontSize: 16 }}
                value={vfsPickPath || candidateVfsFiles[0] || ''}
                onChange={(e) => setVfsPickPath(e.target.value)}
              >
                {candidateVfsFiles.map((fp) => (
                  <option key={fp} value={fp}>{fp.replace('/home/ubuntu/', '~/')}</option>
                ))}
              </select>
              <button type="button" className="yaru-btn primary" style={{ fontSize: 11.5 }} onClick={() => void hideVfsFileIntoVault()}>
                <Lock size={13} /> Ocultar aqui
              </button>
            </div>
            <button type="button" className="yaru-btn" style={{ fontSize: 12 }} onClick={() => secretImportRef.current?.click()}>
              <Upload size={13} /> Importar Foto/Documento direto pro Cofre
            </button>
          </div>

          {previewSecret && (
            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6, borderColor: 'var(--yaru-accent)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13 }}>{previewSecret.title}</strong>
                <button type="button" className="yaru-btn" style={{ padding: '3px 7px', fontSize: 11 }} onClick={() => setPreviewSecret(null)}>
                  Fechar
                </button>
              </div>
              {previewSecret.password.startsWith('data:image/') ? (
                <img src={previewSecret.password} alt={previewSecret.title} style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 8, background: '#000' }} />
              ) : (
                <pre className="mono" style={{ maxHeight: 160, overflow: 'auto', fontSize: 11.5, background: '#0B0B10', padding: 8, borderRadius: 8 }}>
                  {previewSecret.password.slice(0, 4000)}
                </pre>
              )}
            </div>
          )}

          <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {secretFiles.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--yaru-text-dim)', padding: 24, fontSize: 13 }}>
                Nenhum arquivo oculto. Itens movidos para cá somem da Galeria normal e ficam protegidos com AES-256.
              </div>
            ) : (
              secretFiles.map((sf) => (
                <div key={sf.id} className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1, cursor: 'pointer' }} onClick={() => setPreviewSecret(sf)}>
                    {sf.password.startsWith('data:image/') ? <ImageIcon size={16} color="#A855F7" /> : <FilePlus2 size={16} color="#38BDF8" />}
                    <span style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sf.title}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{ padding: '4px 7px', fontSize: 11 }}
                      onClick={async () => {
                        const dest = sf.username.startsWith('/home/') ? sf.username : `/home/ubuntu/Downloads/${sf.title}`;
                        const parent = dest.slice(0, dest.lastIndexOf('/')) || '/home/ubuntu';
                        setVfs((prev) => writeFile(mkdir(prev, parent, true), dest, sf.password, false));
                        await persistSecrets(secretFiles.filter((x) => x.id !== sf.id), masterPass);
                        if (previewSecret?.id === sf.id) setPreviewSecret(null);
                        showToast(`Restaurado para ${dest}`);
                      }}
                    >
                      Restaurar
                    </button>
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{ padding: '4px 7px' }}
                      onClick={() => void persistSecrets(secretFiles.filter((x) => x.id !== sf.id), masterPass)}
                    >
                      <Trash2 size={12} color="#EF4444" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
