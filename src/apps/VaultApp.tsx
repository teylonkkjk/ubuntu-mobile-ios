import { Copy, Eye, EyeOff, KeyRound, Lock, Plus, RefreshCw, Search, Trash2, Unlock } from 'lucide-react';
import { useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { decryptVault, encryptVault, generateStrongPassword, type VaultEntry } from '../os/vaultCrypto';

const VAULT_CIPHER_KEY = 'ubuntu_vault_cipher_v1';

export function VaultApp() {
  const { copyToClipboard, showToast } = useUbuntu();
  const [hasVault, setHasVault] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(VAULT_CIPHER_KEY));
    } catch {
      return false;
    }
  });
  const [unlocked, setUnlocked] = useState(false);
  const [masterPass, setMasterPass] = useState('');
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Nova credencial
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(() => generateStrongPassword(16));
  const [url, setUrl] = useState('');

  const persist = async (nextEntries: VaultEntry[], pass: string) => {
    const cipher = await encryptVault(nextEntries, pass);
    localStorage.setItem(VAULT_CIPHER_KEY, cipher);
    setHasVault(true);
    setEntries(nextEntries);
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

  const handleDelete = async (id: string) => {
    const next = entries.filter((e) => e.id !== id);
    await persist(next, masterPass);
    showToast('Credencial removida do cofre.');
  };

  const handleLock = () => {
    setUnlocked(false);
    setEntries([]);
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
              <strong style={{ fontSize: 15 }}>Cofre de Senhas (AES-256)</strong>
              <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>
                {hasVault ? 'Digite sua senha mestra para abrir' : 'Crie sua senha mestra criptografada'}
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
        <button type="button" className="yaru-btn" onClick={handleLock} title="Bloquear Cofre">
          <Lock size={14} />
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
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{ padding: '4px 7px' }}
                      onClick={() => setRevealedIds((p) => ({ ...p, [item.id]: !p[item.id] }))}
                    >
                      {open ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                    <button
                      type="button"
                      className="yaru-btn primary"
                      style={{ padding: '4px 8px', fontSize: 11.5 }}
                      onClick={() => copyToClipboard(item.password)}
                    >
                      <Copy size={12} /> Senha
                    </button>
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{ padding: '4px 7px' }}
                      onClick={() => void handleDelete(item.id)}
                    >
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
    </div>
  );
}
