import {
  ChevronRight,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  HardDrive,
  Home,
  Package,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { listDir, mkdir, normalizePath, readFile, removeNode, writeFile } from '../os/vfs';

interface DebPackageInfo {
  package: string;
  title: string;
  version: string;
  architecture: string;
  size: string;
  description: string;
}

function parseDebMeta(fileName: string, rawContent: string): DebPackageInfo {
  try {
    const parsed = JSON.parse(rawContent) as Partial<DebPackageInfo>;
    if (parsed.package) {
      return {
        package: parsed.package,
        title: parsed.title || parsed.package,
        version: parsed.version || '1.0.0',
        architecture: parsed.architecture || 'arm64',
        size: parsed.size || '12 MB',
        description: parsed.description || 'Pacote Debian para Ubuntu 26.04 Mobile.',
      };
    }
  } catch {}
  const baseName = fileName.replace(/\.deb$/i, '').split('_')[0] || fileName;
  return {
    package: baseName,
    title: baseName,
    version: '26.04-mobile',
    architecture: 'arm64',
    size: '4.0 MB',
    description: `Pacote local ${fileName}`,
  };
}

export function FilesApp({ initialPath }: { initialPath?: string }) {
  const { vfs, setVfs, setCwd, openApp, isVsCodeInstalled, installedExtra, setInstalledExtra, installVsCode } =
    useUbuntu();
  const [path, setPath] = useState(initialPath || '/home/ubuntu');
  const [newMode, setNewMode] = useState<'dir' | 'file' | null>(null);
  const [newName, setNewName] = useState('');
  const [debPreview, setDebPreview] = useState<DebPackageInfo | null>(null);

  const items = listDir(vfs, path);
  const parts = path === '/' ? [] : path.slice(1).split('/');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newName.trim();
    if (!clean) return;
    const target = normalizePath(clean, path);
    try {
      if (newMode === 'dir') {
        setVfs((prev) => mkdir(prev, target, true));
      } else {
        setVfs((prev) => writeFile(prev, target, '', false));
      }
      setNewName('');
      setNewMode(null);
    } catch {
      // ignora conflito simples
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* Atalhos estilo Nautilus */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          overflowX: 'auto',
          padding: '8px 10px',
          background: 'var(--yaru-surface)',
          borderBottom: '1px solid var(--yaru-border)',
        }}
      >
        {[
          { label: 'Início', target: '/home/ubuntu', icon: Home },
          { label: 'Raiz /', target: '/', icon: HardDrive },
          { label: 'Documentos', target: '/home/ubuntu/Documentos', icon: Folder },
          { label: 'Projetos', target: '/home/ubuntu/Projetos', icon: Folder },
          { label: '/etc', target: '/etc', icon: Folder },
          { label: 'Wallpapers ISO', target: '/usr/share/backgrounds', icon: Folder },
        ].map((q) => (
          <button
            key={q.target}
            type="button"
            className={`yaru-btn ${path === q.target ? 'primary' : ''}`}
            style={{ flexShrink: 0, padding: '5px 10px', fontSize: 12 }}
            onClick={() => setPath(q.target)}
          >
            <q.icon size={13} />
            {q.label}
          </button>
        ))}
      </div>

      {/* Breadcrumbs + Ações */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 10px',
          gap: 8,
          borderBottom: '1px solid var(--yaru-border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, overflowX: 'auto', fontSize: 12.5 }}>
          <button type="button" className="yaru-btn" style={{ padding: '3px 7px' }} onClick={() => setPath('/')}>
            /
          </button>
          {parts.map((part, idx) => {
            const subPath = '/' + parts.slice(0, idx + 1).join('/');
            return (
              <span key={subPath} style={{ display: 'inline-flex', alignItems: 'center' }}>
                <ChevronRight size={13} color="var(--yaru-text-dim)" />
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '3px 7px' }}
                  onClick={() => setPath(subPath)}
                >
                  {part}
                </button>
              </span>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
          <button
            type="button"
            className="yaru-btn"
            style={{ padding: '5px 8px' }}
            onClick={() => setNewMode(newMode === 'dir' ? null : 'dir')}
            title="Nova pasta"
          >
            <FolderPlus size={14} />
          </button>
          <button
            type="button"
            className="yaru-btn"
            style={{ padding: '5px 8px' }}
            onClick={() => setNewMode(newMode === 'file' ? null : 'file')}
            title="Novo arquivo"
          >
            <FilePlus2 size={14} />
          </button>
          <button
            type="button"
            className="yaru-btn"
            style={{ padding: '5px 8px' }}
            onClick={() => {
              setCwd(path);
              openApp('terminal');
            }}
            title="Abrir esta pasta no Terminal"
          >
            <Terminal size={14} />
          </button>
        </div>
      </div>

      {newMode && (
        <form
          onSubmit={handleCreate}
          style={{
            display: 'flex',
            gap: 8,
            padding: '8px 10px',
            background: 'var(--yaru-surface-elevated)',
            borderBottom: '1px solid var(--yaru-border)',
          }}
        >
          <input
            className="yaru-input"
            placeholder={newMode === 'dir' ? 'Nome da nova pasta...' : 'Nome do novo arquivo (ex: teste.py)...'}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
          />
          <button type="submit" className="yaru-btn primary">
            Criar
          </button>
        </form>
      )}

      {debPreview && (
        <div
          className="yaru-card"
          style={{
            margin: 10,
            border: '1px solid var(--yaru-accent)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
              <Package size={16} color="var(--yaru-accent)" /> Instalador `.deb`: {debPreview.title}
            </strong>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '2px 6px' }}
              onClick={() => setDebPreview(null)}
            >
              <X size={13} />
            </button>
          </div>
          <div className="mono" style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>
            Pacote: {debPreview.package} • v{debPreview.version} • {debPreview.architecture} • {debPreview.size}
          </div>
          <div style={{ fontSize: 12.5 }}>{debPreview.description}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {installedExtra.includes(debPreview.package) ||
            (debPreview.package === 'code' && isVsCodeInstalled) ? (
              <>
                <span style={{ color: '#22C55E', fontSize: 12.5, fontWeight: 700, alignSelf: 'center' }}>
                  Já instalado!
                </span>
                {debPreview.package === 'code' && (
                  <button type="button" className="yaru-btn primary" onClick={() => openApp('vscode')}>
                    Abrir VS Code
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                className="yaru-btn primary"
                onClick={() => {
                  if (debPreview.package === 'code') {
                    installVsCode();
                  } else {
                    setInstalledExtra((prev) =>
                      prev.includes(debPreview.package) ? prev : [debPreview.package, ...prev],
                    );
                  }
                }}
              >
                <Download size={14} /> Instalar Pacote .deb
              </button>
            )}
          </div>
        </div>
      )}

      {/* Lista de Arquivos */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--yaru-text-dim)', padding: 28, fontSize: 13 }}>
            Pasta vazia.
          </div>
        ) : (
          items.map((item) => {
            const fullPath = normalizePath(item.name, path);
            const isCode = /\.(py|js|ts|c|cpp|java|go|rs|php|rb|lua|sql|sh|json|md|txt|html)$/i.test(item.name);
            const isDeb = item.name.toLowerCase().endsWith('.deb');
            const isHtml = /\.(html|htm)$/i.test(item.name);
            return (
              <div
                key={fullPath}
                className="yaru-card"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9px 11px',
                }}
              >
                <div
                  style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, cursor: 'pointer' }}
                  onClick={() => {
                    if (item.type === 'dir') {
                      setPath(fullPath);
                    } else if (isDeb) {
                      setDebPreview(parseDebMeta(item.name, readFile(vfs, fullPath) ?? ''));
                    } else {
                      openApp('editor', fullPath);
                    }
                  }}
                >
                  {item.type === 'dir' ? (
                    <Folder size={22} color="#E95420" fill="#E9542033" />
                  ) : isDeb ? (
                    <Package size={21} color="#F59E0B" />
                  ) : isCode ? (
                    <FileCode2 size={21} color="#38BDF8" />
                  ) : (
                    <FileText size={21} color="var(--yaru-text-dim)" />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.name}
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--yaru-text-dim)' }}>
                      {item.permissions} • {item.type === 'dir' ? `${Object.keys(item.children || {}).length} itens` : `${(item.content || '').length} B`}
                    </div>
                  </div>
                </div>

                {item.type === 'file' && isHtml && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{
                      padding: '5px 8px',
                      background: '#FF7139',
                      color: '#fff',
                      border: 'none',
                      fontSize: 11,
                    }}
                    onClick={() => openApp('firefox', fullPath)}
                    title="Abrir no Firefox"
                  >
                    <Globe size={12} /> Firefox
                  </button>
                )}

                {item.type === 'file' && isVsCodeInstalled && !isDeb && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{
                      padding: '5px 8px',
                      background: '#007ACC',
                      color: '#fff',
                      border: 'none',
                      fontSize: 11,
                    }}
                    onClick={() => openApp('vscode', fullPath)}
                    title="Abrir no VS Code"
                  >
                    VS Code
                  </button>
                )}

                {path.startsWith('/home/ubuntu') && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '5px 8px' }}
                    onClick={() => {
                      try {
                        setVfs((prev) => removeNode(prev, fullPath, true));
                      } catch {}
                    }}
                  >
                    <Trash2 size={13} color="#EF4444" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
