import {
  CheckSquare,
  ChevronRight,
  Download,
  FileCode2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  HardDrive,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MoreVertical,
  Package,
  RotateCcw,
  Search,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import {
  copyOrMoveNode,
  emptyTrash,
  findNodes,
  getNode,
  listDir,
  listTrash,
  mkdir,
  moveToTrash,
  normalizePath,
  readFile,
  removeNode,
  restoreFromTrash,
  TRASH_FILES_DIR,
  writeFile,
  type VfsNode,
} from '../os/vfs';
import { unzipVfsFile, zipVfsPath } from '../os/zipEngine';

interface DebPackageInfo {
  package: string;
  title: string;
  version: string;
  architecture: string;
  size: string;
  description: string;
}

const MAX_BINARY_IMPORT_BYTES = 12 * 1024 * 1024;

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

function contentToBlob(content: string, overrideMime?: string): Blob {
  if (content.startsWith('data:')) {
    const comma = content.indexOf(',');
    if (comma >= 0) {
      const meta = content.slice(5, comma);
      const mime = overrideMime || meta.split(';')[0] || 'application/octet-stream';
      const b64 = content.slice(comma + 1);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    }
  }
  return new Blob([content], { type: overrideMime || 'text/plain;charset=utf-8' });
}

export async function exportFileToIphone(fileName: string, content: string): Promise<void> {
  const blob = contentToBlob(content);
  const file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return;
    } catch {
      // fallback download link
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FilesApp({ initialPath }: { initialPath?: string }) {
  const {
    vfs,
    setVfs,
    setCwd,
    openApp,
    isVsCodeInstalled,
    installedExtra,
    setInstalledExtra,
    installVsCode,
    showToast,
  } = useUbuntu();
  const [path, setPath] = useState(initialPath || '/home/ubuntu');
  const [newMode, setNewMode] = useState<'dir' | 'file' | null>(null);
  const [newName, setNewName] = useState('');
  const [debPreview, setDebPreview] = useState<DebPackageInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [moveDest, setMoveDest] = useState('/home/ubuntu/Documentos');
  const [openWithPath, setOpenWithPath] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{
    name: string;
    path: string;
    blobUrl: string;
    sizeBytes: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialPath) {
      setPath(initialPath);
    }
  }, [initialPath]);

  useEffect(() => {
    setSelectedPaths([]);
  }, [path]);

  useEffect(() => {
    const currentUrl = pdfPreview?.blobUrl;
    return () => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [pdfPreview]);

  const inTrash = path === TRASH_FILES_DIR;
  const trashRecords = inTrash ? listTrash(vfs) : [];
  const dirItems = listDir(vfs, path);
  const parts = path === '/' ? [] : path.slice(1).split('/');

  const displayItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return dirItems.map((item) => ({
        item,
        fullPath: normalizePath(item.name, path),
      }));
    }
    const allPaths = findNodes(vfs, path).filter((p) => p !== path);
    const matched: { item: VfsNode; fullPath: string }[] = [];
    for (const p of allPaths) {
      const node = getNode(vfs, p);
      if (!node) continue;
      const name = p.split('/').pop() || p;
      const nameMatch = name.toLowerCase().includes(q) || p.toLowerCase().includes(q);
      const textMatch =
        node.type === 'file' &&
        typeof node.content === 'string' &&
        !node.content.startsWith('data:') &&
        node.content.length < 40_000 &&
        node.content.toLowerCase().includes(q);
      if (nameMatch || textMatch) {
        matched.push({ item: { ...node, name }, fullPath: p });
      }
      if (matched.length >= 60) break;
    }
    return matched;
  }, [dirItems, path, searchQuery, vfs]);

  const flashMsg = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3000);
  };

  const openPdfModal = (fullPath: string, name: string) => {
    const raw = readFile(vfs, fullPath) ?? '';
    const blob = contentToBlob(raw, 'application/pdf');
    const blobUrl = URL.createObjectURL(blob);
    setPdfPreview({ name, path: fullPath, blobUrl, sizeBytes: blob.size });
  };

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
      // ignora conflito
    }
  };

  const handleImportFiles = (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    const targetDir = path.startsWith('/home/ubuntu') ? path : '/home/ubuntu/Downloads';
    Array.from(filesList).forEach((file) => {
      const isBinary =
        file.type.startsWith('image/') ||
        file.type === 'application/pdf' ||
        /\.(png|jpe?g|webp|gif|pdf)$/i.test(file.name);

      if (isBinary && file.size > MAX_BINARY_IMPORT_BYTES) {
        flashMsg(`${file.name}: limite máximo de 12 MB para importação binária.`);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const destPath = normalizePath(file.name, targetDir);
        setVfs((prev) => writeFile(mkdir(prev, targetDir, true), destPath, result, false));
        flashMsg(`Arquivo importado: ${destPath}`);
      };
      if (isBinary) reader.readAsDataURL(file);
      else reader.readAsText(file);
    });
  };

  const handleExportBackup = () => {
    const homeNode = getNode(vfs, '/home/ubuntu');
    if (!homeNode) return;
    void exportFileToIphone('ubuntu-26.04-backup.json', JSON.stringify(homeNode, null, 2));
    flashMsg('Backup /home/ubuntu exportado.');
  };

  const handleRestoreBackup = (filesList: FileList | null) => {
    const file = filesList?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as VfsNode;
        if (parsed.type !== 'dir' || !parsed.children) {
          flashMsg('Arquivo de backup inválido.');
          return;
        }
        setVfs((prev) => {
          const clone = JSON.parse(JSON.stringify(prev)) as VfsNode;
          if (clone.children?.home?.children) {
            clone.children.home.children.ubuntu = parsed;
          }
          return clone;
        });
        flashMsg('Backup restaurado em /home/ubuntu!');
      } catch {
        flashMsg('Falha ao ler arquivo JSON de backup.');
      }
    };
    reader.readAsText(file);
  };

  const toggleSelect = (fullPath: string) => {
    setSelectedPaths((prev) =>
      prev.includes(fullPath) ? prev.filter((p) => p !== fullPath) : [...prev, fullPath],
    );
  };

  const handleBatchZip = () => {
    if (selectedPaths.length === 0) return;
    const tmpFolder = `/home/ubuntu/.batch_zip_${Date.now().toString(36)}`;
    let next = mkdir(vfs, tmpFolder, true);
    for (const p of selectedPaths) {
      const name = p.split('/').pop() || 'item';
      try {
        next = copyOrMoveNode(next, p, `${tmpFolder}/${name}`, false);
      } catch {}
    }
    const outZip = normalizePath(`selecao_${Date.now().toString(36)}.zip`, path.startsWith('/home/ubuntu') ? path : '/home/ubuntu/Downloads');
    const zipped = zipVfsPath(next, tmpFolder, outZip);
    const cleaned = removeNode(zipped.vfs, tmpFolder, true);
    setVfs(cleaned);
    setSelectedPaths([]);
    setSelectMode(false);
    showToast(`Compactados ${zipped.fileCount} item(ns) -> ${outZip.split('/').pop()}`);
  };

  const handleBatchMove = () => {
    if (selectedPaths.length === 0) return;
    let next = mkdir(vfs, moveDest, true);
    let moved = 0;
    for (const p of selectedPaths) {
      const name = p.split('/').pop() || 'item';
      const target = normalizePath(name, moveDest);
      if (target === p) continue;
      try {
        next = copyOrMoveNode(next, p, target, true);
        moved++;
      } catch {}
    }
    setVfs(next);
    setSelectedPaths([]);
    setSelectMode(false);
    showToast(`${moved} item(ns) movido(s) para ${moveDest}`);
  };

  const handleBatchDelete = () => {
    if (selectedPaths.length === 0) return;
    let next = vfs;
    for (const p of selectedPaths) {
      try {
        if (inTrash) {
          next = removeNode(next, p, true);
        } else {
          next = moveToTrash(next, p).vfs;
        }
      } catch {}
    }
    setVfs(next);
    setSelectedPaths([]);
    setSelectMode(false);
    showToast(inTrash ? 'Itens excluídos permanentemente.' : 'Itens movidos para a Lixeira.');
  };

  const handlePrimaryOpen = (item: VfsNode, fullPath: string) => {
    if (selectMode) {
      toggleSelect(fullPath);
      return;
    }
    const lower = item.name.toLowerCase();
    if (item.type === 'dir') {
      setPath(fullPath);
    } else if (lower.endsWith('.deb')) {
      setDebPreview(parseDebMeta(item.name, readFile(vfs, fullPath) ?? ''));
    } else if (lower.endsWith('.zip')) {
      void unzipVfsFile(vfs, fullPath, path)
        .then((res) => {
          setVfs(res.vfs);
          flashMsg(`Extraído(s) ${res.extracted.length} arquivo(s) de ${item.name}!`);
        })
        .catch((err) => flashMsg(err instanceof Error ? err.message : String(err)));
    } else if (lower.endsWith('.pdf')) {
      openPdfModal(fullPath, item.name);
    } else if (/\.(mp3|wav|m4a|ogg|aac|mp4|mov|webm)$/i.test(lower)) {
      openApp('media', fullPath);
    } else if (/\.(png|jpe?g|webp|gif|svg)$/i.test(lower)) {
      openApp('gallery', fullPath);
    } else if (lower.endsWith('.csv')) {
      openApp('docs', fullPath);
    } else {
      openApp('editor', fullPath);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={backupInputRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleRestoreBackup(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Atalhos estilo Nautilus */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          overflowX: 'auto',
          padding: '8px 10px',
          background: 'var(--yaru-surface)',
          borderBottom: '1px solid var(--yaru-border)',
          flexShrink: 0,
        }}
      >
        {[
          { label: 'Início', target: '/home/ubuntu', icon: Home },
          { label: 'Documentos', target: '/home/ubuntu/Documentos', icon: Folder },
          { label: 'Downloads', target: '/home/ubuntu/Downloads', icon: Folder },
          { label: 'Imagens', target: '/home/ubuntu/Imagens', icon: Folder },
          { label: 'Projetos', target: '/home/ubuntu/Projetos', icon: Folder },
          { label: 'Lixeira', target: TRASH_FILES_DIR, icon: Trash2 },
          { label: 'Raiz /', target: '/', icon: HardDrive },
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

      {/* Barra Importar/Exportar + Ferramentas 2.0 */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '6px 10px',
          background: 'var(--yaru-surface-elevated)',
          borderBottom: '1px solid var(--yaru-border)',
          overflowX: 'auto',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          className="yaru-btn primary"
          style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={13} /> Importar
        </button>
        <button
          type="button"
          className="yaru-btn"
          style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }}
          onClick={handleExportBackup}
        >
          <Download size={13} /> Backup
        </button>
        <button
          type="button"
          className="yaru-btn"
          style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }}
          onClick={() => backupInputRef.current?.click()}
        >
          Restaurar
        </button>
        <button
          type="button"
          className={`yaru-btn ${selectMode ? 'primary' : ''}`}
          style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }}
          onClick={() => {
            setSelectMode((s) => !s);
            setSelectedPaths([]);
          }}
        >
          <CheckSquare size={13} /> Selecionar
        </button>
        <button
          type="button"
          className="yaru-btn"
          style={{ padding: '5px 9px', fontSize: 11.5, flexShrink: 0 }}
          onClick={() => setViewMode((v) => (v === 'list' ? 'grid' : 'list'))}
          title="Alternar Lista / Grade"
        >
          {viewMode === 'list' ? <LayoutGrid size={13} /> : <List size={13} />}
        </button>
      </div>

      {/* Busca Recursiva */}
      <div style={{ padding: '6px 10px', background: 'var(--yaru-surface)', borderBottom: '1px solid var(--yaru-border)', display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <Search size={14} color="var(--yaru-text-dim)" />
        <input
          className="yaru-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={`Buscar em ${path} (nome ou conteúdo)...`}
          style={{ padding: '4px 8px', fontSize: 16 }}
        />
        {searchQuery && (
          <button type="button" className="yaru-btn" style={{ padding: '4px 7px' }} onClick={() => setSearchQuery('')}>
            <X size={13} />
          </button>
        )}
      </div>

      {statusMsg && (
        <div
          style={{
            padding: '6px 10px',
            background: '#1E293B',
            color: '#93C5FD',
            fontSize: 12,
            borderBottom: '1px solid #3B82F6',
            flexShrink: 0,
          }}
        >
          {statusMsg}
        </div>
      )}

      {/* Breadcrumbs + Ações */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 10px',
          gap: 8,
          borderBottom: '1px solid var(--yaru-border)',
          flexShrink: 0,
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
            flexShrink: 0,
          }}
        >
          <input
            className="yaru-input"
            placeholder={newMode === 'dir' ? 'Nome da nova pasta...' : 'Nome do novo arquivo (ex: teste.py)...'}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
            style={{ fontSize: 16 }}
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
            <button type="button" className="yaru-btn" style={{ padding: '2px 6px' }} onClick={() => setDebPreview(null)}>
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
                  if (debPreview.package === 'code') installVsCode();
                  else {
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

      {/* Lista ou Grade de Arquivos */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 10,
          display: viewMode === 'grid' ? 'grid' : 'flex',
          gridTemplateColumns: viewMode === 'grid' ? 'repeat(3, 1fr)' : undefined,
          flexDirection: viewMode === 'list' ? 'column' : undefined,
          gap: 8,
          alignContent: 'start',
        }}
      >
        {inTrash && (
          <div
            className="yaru-card"
            style={{
              gridColumn: viewMode === 'grid' ? '1 / -1' : undefined,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              borderColor: '#EF4444',
            }}
          >
            <span style={{ fontSize: 12 }}>
              <strong>Lixeira Ubuntu:</strong> {dirItems.length} item(ns)
            </span>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '5px 9px', fontSize: 11.5, color: '#FCA5A5' }}
              disabled={dirItems.length === 0}
              onClick={() => {
                setVfs((prev) => emptyTrash(prev));
                showToast('Lixeira esvaziada.');
              }}
            >
              <Trash2 size={13} /> Esvaziar Lixeira
            </button>
          </div>
        )}

        {displayItems.length === 0 ? (
          <div
            style={{
              gridColumn: viewMode === 'grid' ? '1 / -1' : undefined,
              textAlign: 'center',
              color: 'var(--yaru-text-dim)',
              padding: 28,
              fontSize: 13,
            }}
          >
            {searchQuery
              ? 'Nenhum resultado encontrado.'
              : inTrash
                ? 'Lixeira vazia.'
                : 'Pasta vazia. Use "Importar" acima ou crie um arquivo novo.'}
          </div>
        ) : (
          displayItems.map(({ item, fullPath }) => {
            const lower = item.name.toLowerCase();
            const isCode = /\.(py|js|ts|c|cpp|java|go|rs|php|rb|lua|sql|sh|json|md|txt|html)$/i.test(lower);
            const isDeb = lower.endsWith('.deb');
            const isZip = lower.endsWith('.zip');
            const isHtml = /\.(html|htm)$/i.test(lower);
            const isPdf = lower.endsWith('.pdf');
            const isImg = /\.(png|jpe?g|webp|gif|svg)$/i.test(lower);
            const isMediaOrPdf = isImg || isPdf;
            const isDocOrSheet = /\.(csv|md)$/i.test(lower);
            const isSelected = selectedPaths.includes(fullPath);
            const thumbSrc = isImg && item.content?.startsWith('data:') ? item.content : null;

            if (viewMode === 'grid') {
              return (
                <div
                  key={fullPath}
                  className="yaru-card"
                  onClick={() => handlePrimaryOpen(item, fullPath)}
                  style={{
                    padding: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    cursor: 'pointer',
                    borderColor: isSelected ? 'var(--yaru-accent)' : undefined,
                  }}
                >
                  {selectMode && (
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(fullPath)}
                      onClick={(e) => e.stopPropagation()}
                      style={{ alignSelf: 'flex-start' }}
                    />
                  )}
                  {thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={item.name}
                      style={{ width: '100%', height: 64, objectFit: 'cover', borderRadius: 8 }}
                    />
                  ) : item.type === 'dir' ? (
                    <Folder size={34} color="#E95420" fill="#E9542033" />
                  ) : isPdf ? (
                    <FileText size={32} color="#EF4444" />
                  ) : isCode ? (
                    <FileCode2 size={32} color="#38BDF8" />
                  ) : (
                    <FileText size={32} color="var(--yaru-text-dim)" />
                  )}
                  <div style={{ fontSize: 11.5, fontWeight: 600, textAlign: 'center', wordBreak: 'break-word', width: '100%' }}>
                    {item.name}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={fullPath}
                className="yaru-card"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '9px 10px',
                  borderColor: isSelected ? 'var(--yaru-accent)' : undefined,
                }}
              >
                {selectMode && (
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(fullPath)}
                  />
                )}
                <div
                  style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, cursor: 'pointer' }}
                  onClick={() => handlePrimaryOpen(item, fullPath)}
                >
                  {thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={item.name}
                      style={{ width: 28, height: 28, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }}
                    />
                  ) : item.type === 'dir' ? (
                    <Folder size={22} color="#E95420" fill="#E9542033" />
                  ) : isDeb || isZip ? (
                    <Package size={21} color="#F59E0B" />
                  ) : isPdf ? (
                    <FileText size={21} color="#EF4444" />
                  ) : isMediaOrPdf ? (
                    <ImageIcon size={21} color="#A855F7" />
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
                      {searchQuery ? fullPath : `${item.permissions} (${item.owner}) • ${item.type === 'dir' ? `${Object.keys(item.children || {}).length} itens` : `${(item.content || '').length} B`}`}
                    </div>
                    {inTrash && (() => {
                      const rec = trashRecords.find((r) => r.trashName === item.name);
                      return rec ? (
                        <div className="mono" style={{ fontSize: 10.5, color: '#9CA3AF' }}>
                          Origem: {rec.originalPath}
                        </div>
                      ) : null;
                    })()}
                  </div>
                </div>

                {item.type === 'dir' && path.startsWith('/home/ubuntu') && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '5px 7px', fontSize: 11 }}
                    onClick={() => {
                      try {
                        const outZip = normalizePath(`${item.name}.zip`, path);
                        const res = zipVfsPath(vfs, fullPath, outZip);
                        setVfs(res.vfs);
                        flashMsg(`Compactado ${res.fileCount} arquivo(s) -> ${item.name}.zip`);
                      } catch (err) {
                        flashMsg(err instanceof Error ? err.message : String(err));
                      }
                    }}
                    title="Compactar pasta em ZIP"
                  >
                    ZIP
                  </button>
                )}

                {item.type === 'file' && isZip && (
                  <button
                    type="button"
                    className="yaru-btn primary"
                    style={{ padding: '5px 7px', fontSize: 11 }}
                    onClick={() => {
                      void unzipVfsFile(vfs, fullPath, path)
                        .then((res) => {
                          setVfs(res.vfs);
                          flashMsg(`Extraído(s) ${res.extracted.length} arquivo(s)!`);
                        })
                        .catch((err) => flashMsg(err instanceof Error ? err.message : String(err)));
                    }}
                  >
                    Extrair
                  </button>
                )}

                {item.type === 'file' && isHtml && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '5px 7px', background: '#2563EB', color: '#fff', border: 'none', fontSize: 11 }}
                    onClick={() => openApp('firefox', fullPath)}
                    title="Abrir no Chromium"
                  >
                    <Globe size={12} />
                  </button>
                )}

                {item.type === 'file' && isDocOrSheet && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '5px 7px', background: '#16A34A', color: '#fff', border: 'none', fontSize: 11 }}
                    onClick={() => openApp('docs', fullPath)}
                    title="Abrir no LibreOffice Docs"
                  >
                    <FileSpreadsheet size={12} />
                  </button>
                )}

                {item.type === 'file' && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '5px 7px' }}
                    onClick={() => setOpenWithPath(openWithPath === fullPath ? null : fullPath)}
                    title="Abrir com..."
                  >
                    <MoreVertical size={13} />
                  </button>
                )}

                {inTrash && (
                  <button
                    type="button"
                    className="yaru-btn primary"
                    style={{ padding: '5px 7px', fontSize: 11 }}
                    onClick={() => {
                      try {
                        const res = restoreFromTrash(vfs, item.name);
                        setVfs(res.vfs);
                        showToast(`Restaurado: ${res.restoredPath}`);
                      } catch (err) {
                        flashMsg(err instanceof Error ? err.message : String(err));
                      }
                    }}
                    title="Restaurar para pasta original"
                  >
                    <RotateCcw size={12} /> Restaurar
                  </button>
                )}

                {path.startsWith('/home/ubuntu') && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '5px 7px' }}
                    onClick={() => {
                      try {
                        if (inTrash) {
                          setVfs((prev) => removeNode(prev, fullPath, true));
                          showToast(`Removido permanentemente: ${item.name}`);
                        } else {
                          const res = moveToTrash(vfs, fullPath);
                          setVfs(res.vfs);
                          showToast(`Movido para a Lixeira: ${item.name}`);
                        }
                      } catch (err) {
                        flashMsg(err instanceof Error ? err.message : String(err));
                      }
                    }}
                    title={inTrash ? 'Apagar permanentemente' : 'Mover para Lixeira'}
                  >
                    <Trash2 size={13} color="#EF4444" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Barra de Seleção em Lote */}
      {selectMode && selectedPaths.length > 0 && (
        <div
          style={{
            padding: '8px 10px',
            background: '#18181F',
            borderTop: '1px solid var(--yaru-accent)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <strong style={{ fontSize: 12 }}>{selectedPaths.length} selecionado(s)</strong>
            <select
              className="yaru-input"
              style={{ flex: 1, padding: '4px 6px', fontSize: 16 }}
              value={moveDest}
              onChange={(e) => setMoveDest(e.target.value)}
            >
              <option value="/home/ubuntu">Início (/home/ubuntu)</option>
              <option value="/home/ubuntu/Documentos">Documentos</option>
              <option value="/home/ubuntu/Downloads">Downloads</option>
              <option value="/home/ubuntu/Imagens">Imagens</option>
              <option value="/home/ubuntu/Projetos">Projetos</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="yaru-btn primary" style={{ flex: 1, fontSize: 11.5 }} onClick={handleBatchZip}>
              ZIP Lote
            </button>
            <button type="button" className="yaru-btn" style={{ flex: 1, fontSize: 11.5 }} onClick={handleBatchMove}>
              Mover
            </button>
            <button type="button" className="yaru-btn" style={{ flex: 1, fontSize: 11.5, color: '#FCA5A5' }} onClick={handleBatchDelete}>
              Excluir
            </button>
          </div>
        </div>
      )}

      {/* Modal Abrir com... */}
      {openWithPath && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            zIndex: 30,
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
          onClick={() => setOpenWithPath(null)}
        >
          <div className="yaru-card" style={{ width: '100%', maxWidth: 290, display: 'flex', flexDirection: 'column', gap: 7 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Abrir "{openWithPath.split('/').pop()}" com:
              </strong>
              <button type="button" className="yaru-btn" style={{ padding: '3px 6px' }} onClick={() => setOpenWithPath(null)}>
                <X size={13} />
              </button>
            </div>
            <button type="button" className="yaru-btn" onClick={() => { openApp('editor', openWithPath); setOpenWithPath(null); }}>Editor de Código</button>
            {isVsCodeInstalled && (
              <button type="button" className="yaru-btn" onClick={() => { openApp('vscode', openWithPath); setOpenWithPath(null); }}>Visual Studio Code</button>
            )}
            <button type="button" className="yaru-btn" onClick={() => { openPdfModal(openWithPath, openWithPath.split('/').pop() || 'doc.pdf'); setOpenWithPath(null); }}>Leitor de PDF</button>
            <button type="button" className="yaru-btn" onClick={() => { openApp('gallery', openWithPath); setOpenWithPath(null); }}>Galeria</button>
            <button type="button" className="yaru-btn" onClick={() => { openApp('media', openWithPath); setOpenWithPath(null); }}>Player de Mídia</button>
            <button type="button" className="yaru-btn" onClick={() => { openApp('firefox', openWithPath); setOpenWithPath(null); }}>Chromium</button>
            <button
              type="button"
              className="yaru-btn primary"
              onClick={() => {
                const raw = readFile(vfs, openWithPath) ?? '';
                void exportFileToIphone(openWithPath.split('/').pop() || 'arquivo', raw);
                setOpenWithPath(null);
              }}
            >
              <Download size={13} /> Exportar / Compartilhar
            </button>
          </div>
        </div>
      )}

      {/* Visualizador PDF Embutido */}
      {pdfPreview && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: '#0F172A',
            zIndex: 40,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: '#18181F', borderBottom: '1px solid var(--yaru-border)', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                📄 {pdfPreview.name}
              </div>
              <div className="mono" style={{ fontSize: 10.5, color: '#9CA3AF' }}>
                {(pdfPreview.sizeBytes / 1024).toFixed(1)} KB
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="yaru-btn primary"
                style={{ padding: '5px 8px', fontSize: 11.5 }}
                onClick={() => {
                  const raw = readFile(vfs, pdfPreview.path) ?? '';
                  void exportFileToIphone(pdfPreview.name, raw);
                }}
              >
                <Download size={13} /> Exportar
              </button>
              <button type="button" className="yaru-btn" style={{ padding: '5px 8px' }} onClick={() => setPdfPreview(null)}>
                <X size={14} />
              </button>
            </div>
          </div>
          <object
            data={pdfPreview.blobUrl}
            type="application/pdf"
            style={{ flex: 1, width: '100%', height: '100%', border: 'none', background: '#fff' }}
          >
            <iframe
              src={pdfPreview.blobUrl}
              title={pdfPreview.name}
              style={{ width: '100%', height: '100%', border: 'none' }}
            />
          </object>
        </div>
      )}
    </div>
  );
}
