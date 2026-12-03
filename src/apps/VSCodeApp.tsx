import {
  Blocks,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  Files,
  Folder,
  FolderPlus,
  GitBranch,
  Play,
  Save,
  Search,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type CodeRunResult, detectLanguage, executeCodeUniversal } from '../os/codeRunner';
import { cloneGitHubRepo, findGitRoot, pushFileToGitHub, runCurlHttp, runGitCommand } from '../os/gitEngine';
import { findLanguageByPath, LANGUAGE_CATALOG, type LanguageSpec } from '../os/remoteCompiler';
import { executeShellLine } from '../os/shellEngine';
import { useUbuntu } from '../os/useUbuntuStore';
import { bundleLocalHtml } from '../os/webBundler';
import {
  findNodes,
  getNode,
  listDir,
  mkdir,
  normalizePath,
  readFile,
  removeNode,
  writeFile,
  type VfsNode,
} from '../os/vfs';

const VSCODE_EXTS_KEY = 'ubuntu_vscode_exts_v1';

interface VsExtension {
  id: string;
  name: string;
  publisher: string;
  description: string;
  enabled: boolean;
}

const DEFAULT_EXTENSIONS: VsExtension[] = [
  {
    id: 'ms-python.python',
    name: 'Python',
    publisher: 'Microsoft',
    description: 'IntelliSense, f-strings, funções e runtime Python 3.14.',
    enabled: true,
  },
  {
    id: 'vscode.typescript-language-features',
    name: 'JavaScript & Node.js',
    publisher: 'Visual Studio Code',
    description: 'Execução Node/JS/TS com console estruturado.',
    enabled: true,
  },
  {
    id: 'ritwickdey.liveserver',
    name: 'HTML Live Preview',
    publisher: 'VS Code Mobile',
    description: 'Preview HTML5 + CSS + JS em tempo real no painel.',
    enabled: true,
  },
  {
    id: 'mads-hartmann.bash-ide-vscode',
    name: 'Bash / Shell Script',
    publisher: 'Ubuntu Dev',
    description: 'Execução integrada de scripts .sh no terminal VFS.',
    enabled: true,
  },
  {
    id: 'ubuntu.yaru-dark-theme',
    name: 'Ubuntu Yaru Dark+ Theme',
    publisher: 'Canonical',
    description: 'Acentos Yaru sobre Dark+ no status bar.',
    enabled: false,
  },
];

function loadExtensions(): VsExtension[] {
  try {
    const raw = localStorage.getItem(VSCODE_EXTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as VsExtension[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_EXTENSIONS;
}

const QUICK_SYMBOLS = ['    ', '()', '{}', '[]', '"', "'", '=', ':', ';', '=>', '#', '//'];

function ensureDirAndWrite(vfs: VfsNode, absPath: string, content: string): VfsNode {
  const norm = normalizePath(absPath, '/home/ubuntu');
  const lastSlash = norm.lastIndexOf('/');
  const parentDir = lastSlash > 0 ? norm.slice(0, lastSlash) : '/';
  const withDir = parentDir !== '/' ? mkdir(vfs, parentDir, true) : vfs;
  return writeFile(withDir, norm, content, false);
}

function starterContent(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.py')) {
    return '# Novo script Python no VS Code Mobile\nnome = "Ubuntu"\nfor i in range(1, 4):\n    print(f"{nome} passo {i}")\n';
  }
  if (lower.endsWith('.js') || lower.endsWith('.ts')) {
    return '// Novo script JS no VS Code Mobile\nconst numeros = [1, 2, 3, 4];\nconsole.log("Soma:", numeros.reduce((a, b) => a + b, 0));\n';
  }
  if (lower.endsWith('.html')) {
    return '<!DOCTYPE html>\n<html>\n<body style="background:#18181b;color:#fff;font-family:sans-serif;padding:16px">\n  <h2>Olá do VS Code!</h2>\n</body>\n</html>\n';
  }
  if (lower.endsWith('.sh')) {
    return '#!/bin/bash\necho "Executando script Bash"\nls -la /home/ubuntu\n';
  }
  return '';
}

function extColor(path: string): string {
  const spec = findLanguageByPath(path);
  if (spec) return spec.color;
  if (path.toLowerCase().endsWith('.html')) return '#F97316';
  return '#9CA3AF';
}

function langLabel(lang: string, path: string): string {
  const spec = findLanguageByPath(path);
  if (spec) return spec.runtimeLabel;
  if (lang === 'html') return 'HTML5';
  return 'Plain Text';
}

const KEYWORDS_REGEX =
  /\b(def|class|return|if|elif|else|for|while|break|continue|pass|import|from|as|try|except|finally|raise|with|lambda|in|not|and|or|is|True|False|None|function|const|let|var|async|await|export|default|interface|type|new|throw|catch|switch|case|int|float|double|char|void|bool|string|struct|enum|public|private|static|package|func|fn|mut|pub|impl|match|use|SELECT|FROM|WHERE|CREATE|TABLE|INSERT|INTO|VALUES|UPDATE|DELETE|ORDER|BY|ASC|DESC|LIMIT|COUNT|SUM|AVG|echo)\b/;

function highlightLine(line: string, lineKey: number): React.ReactNode {
  const tokenRe =
    /(#.*$|\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*(?=\s*\()|\b[A-Za-z_]\w*\b)/gm;
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = tokenRe.exec(line)) !== null) {
    if (m.index > last) {
      parts.push(line.slice(last, m.index));
    }
    const tok = m[0];
    let color = '#D4D4D4';
    if (tok.startsWith('#') || tok.startsWith('//')) {
      color = '#6A9955';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      color = '#CE9178';
    } else if (/^\d/.test(tok)) {
      color = '#B5CEA8';
    } else if (KEYWORDS_REGEX.test(tok)) {
      color = '#569CD6';
    } else if (line[m.index + tok.length] === '(' || /^\s*\(/.test(line.slice(m.index + tok.length))) {
      color = '#DCDCAA';
    }
    parts.push(
      <span key={`${lineKey}_${k++}`} style={{ color }}>
        {tok}
      </span>,
    );
    last = m.index + tok.length;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts.length ? parts : ' ';
}

function renderHighlightedCode(code: string): React.ReactNode {
  const lines = code.split('\n');
  return lines.map((line, i) => (
    <div key={i} style={{ minHeight: 24 }}>
      {highlightLine(line, i)}
    </div>
  ));
}

export function VSCodeApp({ initialPath }: { initialPath?: string }) {
  const {
    vfs,
    setVfs,
    cwd,
    setCwd,
    settings,
    installedExtra,
    setInstalledExtra,
    uptimeSec,
  } = useUbuntu();

  const startFile = normalizePath(initialPath || '/home/ubuntu/ola.py', '/home/ubuntu');

  const [openTabs, setOpenTabs] = useState<string[]>([startFile]);
  const [activeTab, setActiveTab] = useState<string>(startFile);
  const [buffers, setBuffers] = useState<Record<string, string>>(() => ({
    [startFile]: readFile(vfs, startFile) ?? '',
  }));
  const [dirtyTabs, setDirtyTabs] = useState<Record<string, boolean>>({});
  const [sidebarView, setSidebarView] = useState<'explorer' | 'search' | 'git' | 'extensions' | null>(null);
  const [gitRepoDir, setGitRepoDir] = useState('/home/ubuntu');
  const [gitCommitMsg, setGitCommitMsg] = useState('');
  const [gitBranchInput, setGitBranchInput] = useState('');
  const [gitNotice, setGitNotice] = useState<string | null>(null);
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({
    '/home/ubuntu': true,
    '/home/ubuntu/Projetos': true,
  });
  const [newItemMode, setNewItemMode] = useState<'file' | 'dir' | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [extensions, setExtensions] = useState<VsExtension[]>(loadExtensions);

  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<'output' | 'terminal' | 'stdin'>('output');
  const [stdinText, setStdinText] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [runResult, setRunResult] = useState<CodeRunResult | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [termLines, setTermLines] = useState<string[]>([
    `VS Code Integrated Terminal — bash ${settings.userName}@${settings.hostname}`,
  ]);
  const [termInput, setTermInput] = useState('');
  const [cursorInfo, setCursorInfo] = useState({ line: 1, col: 1 });
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [ghSync, setGhSync] = useState<{ repo: string; branch: string; token: string }>(() => {
    try {
      const raw = localStorage.getItem('ubuntu_github_sync_v1');
      if (raw) return JSON.parse(raw);
    } catch {}
    return { repo: '', branch: 'main', token: '' };
  });
  const [pushingGh, setPushingGh] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('ubuntu_github_sync_v1', JSON.stringify(ghSync));
    } catch {}
  }, [ghSync]);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const lastInitialRef = useRef<string | undefined>(initialPath);

  useEffect(() => {
    try {
      localStorage.setItem(VSCODE_EXTS_KEY, JSON.stringify(extensions));
    } catch {}
  }, [extensions]);

  // Abre uma nova aba apenas quando initialPath mudar externamente (nunca reseta com vfs)
  useEffect(() => {
    if (!initialPath || initialPath === lastInitialRef.current) return;
    lastInitialRef.current = initialPath;
    const norm = normalizePath(initialPath, '/home/ubuntu');
    setOpenTabs((tabs) => (tabs.includes(norm) ? tabs : [...tabs, norm]));
    setBuffers((prev) =>
      norm in prev ? prev : { ...prev, [norm]: readFile(vfs, norm) ?? '' },
    );
    setActiveTab(norm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  const currentCode = buffers[activeTab] ?? '';
  const currentLang = detectLanguage(activeTab, currentCode);
  const lineCount = Math.max(1, currentCode.split('\n').length);

  const yaruThemeActive = extensions.some(
    (e) => e.id === 'ubuntu.yaru-dark-theme' && e.enabled,
  );
  const statusBarBg = yaruThemeActive ? '#E95420' : '#007ACC';

  const openFileTab = (absPath: string) => {
    const norm = normalizePath(absPath, '/home/ubuntu');
    setOpenTabs((tabs) => (tabs.includes(norm) ? tabs : [...tabs, norm]));
    setBuffers((prev) =>
      norm in prev ? prev : { ...prev, [norm]: readFile(vfs, norm) ?? '' },
    );
    setActiveTab(norm);
    setSidebarView(null);
  };

  const closeTab = (pathToClose: string) => {
    setOpenTabs((tabs) => {
      const remaining = tabs.filter((t) => t !== pathToClose);
      if (activeTab === pathToClose) {
        const nextActive = remaining[remaining.length - 1] || '/home/ubuntu/ola.py';
        if (remaining.length === 0) {
          setBuffers((prev) => ({
            ...prev,
            [nextActive]: prev[nextActive] ?? readFile(vfs, nextActive) ?? '',
          }));
          setActiveTab(nextActive);
          return [nextActive];
        }
        setActiveTab(nextActive);
      }
      return remaining;
    });
  };

  const updateCursor = () => {
    const el = editorRef.current;
    if (!el) return;
    const pos = el.selectionStart ?? 0;
    const before = currentCode.slice(0, pos);
    const lines = before.split('\n');
    setCursorInfo({ line: lines.length, col: (lines[lines.length - 1]?.length ?? 0) + 1 });
  };

  const handleCodeChange = (nextVal: string) => {
    setBuffers((prev) => ({ ...prev, [activeTab]: nextVal }));
    setDirtyTabs((prev) => ({ ...prev, [activeTab]: true }));
  };

  const handleSaveActive = () => {
    try {
      setVfs((prev) => ensureDirAndWrite(prev, activeTab, currentCode));
      setDirtyTabs((prev) => ({ ...prev, [activeTab]: false }));
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 1200);
    } catch (err) {
      setPanelOpen(true);
      setPanelTab('output');
      setRunResult({
        output: err instanceof Error ? err.message : String(err),
        isError: true,
        exitCode: 1,
        durationMs: 1,
        language: 'VS Code',
      });
    }
  };

  const handleCreateTemplate = (spec: LanguageSpec) => {
    const target = `/home/ubuntu/Projetos/${spec.defaultFilename}`;
    setVfs((prev) => ensureDirAndWrite(prev, target, spec.templateCode));
    setOpenTabs((tabs) => (tabs.includes(target) ? tabs : [...tabs, target]));
    setBuffers((prev) => ({ ...prev, [target]: spec.templateCode }));
    setDirtyTabs((prev) => ({ ...prev, [target]: false }));
    setActiveTab(target);
    setShowLangPicker(false);
    setSidebarView(null);
  };

  const handleRunActive = async () => {
    if (isRunning) return;
    setIsRunning(true);
    try {
      let workingVfs = ensureDirAndWrite(vfs, activeTab, currentCode);
      let workingCwd = cwd;
      let workingExtra = installedExtra;

      const res = await executeCodeUniversal({
        filePath: activeTab,
        source: currentCode,
        stdin: stdinText,
        mode: settings.compilerMode,
        customServerUrl: settings.customCompilerUrl,
        runBash: (bashScript) => {
          const outLines: string[] = [];
          for (const raw of bashScript.split(/\r?\n/)) {
            const t = raw.trim();
            if (!t || t.startsWith('#')) continue;
            const stepRes = executeShellLine(t, {
              vfs: workingVfs,
              cwd: workingCwd,
              userName: settings.userName,
              hostname: settings.hostname,
              history: [],
              installedExtra: workingExtra,
              uptimeSec,
            });
            workingVfs = stepRes.vfs;
            workingCwd = stepRes.cwd;
            workingExtra = stepRes.installedExtra;
            if (stepRes.output) outLines.push(stepRes.output);
          }
          return outLines.join('\n');
        },
      });

      setVfs(workingVfs);
      setCwd(workingCwd);
      setInstalledExtra(workingExtra);
      setDirtyTabs((prev) => ({ ...prev, [activeTab]: false }));
      if (res.isHtmlPreview) {
        setRunResult({ ...res, htmlContent: bundleLocalHtml(workingVfs, activeTab) || res.htmlContent });
      } else {
        setRunResult(res);
      }
      setPanelOpen(true);
      setPanelTab('output');
    } catch (err) {
      setRunResult({
        output: err instanceof Error ? err.message : String(err),
        isError: true,
        exitCode: 1,
        durationMs: 1,
        language: 'Erro',
      });
      setPanelOpen(true);
      setPanelTab('output');
    } finally {
      setIsRunning(false);
    }
  };

  const insertSymbol = (sym: string) => {
    const el = editorRef.current;
    if (!el) {
      handleCodeChange(currentCode + sym);
      return;
    }
    const start = el.selectionStart ?? currentCode.length;
    const end = el.selectionEnd ?? currentCode.length;
    const next = currentCode.slice(0, start) + sym + currentCode.slice(end);
    handleCodeChange(next);
    const nextPos = sym.length === 2 && (sym === '()' || sym === '{}' || sym === '[]')
      ? start + 1
      : start + sym.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newItemName.trim();
    if (!clean) return;
    const target = normalizePath(clean, '/home/ubuntu');
    try {
      if (newItemMode === 'dir') {
        setVfs((prev) => mkdir(prev, target, true));
        setExpandedDirs((prev) => ({ ...prev, [target]: true }));
      } else {
        const initialText = starterContent(clean);
        setVfs((prev) => ensureDirAndWrite(prev, target, initialText));
        setOpenTabs((tabs) => (tabs.includes(target) ? tabs : [...tabs, target]));
        setBuffers((prev) => ({ ...prev, [target]: initialText }));
        setDirtyTabs((prev) => ({ ...prev, [target]: false }));
        setActiveTab(target);
        setSidebarView(null);
      }
      setNewItemName('');
      setNewItemMode(null);
    } catch {}
  };

  const handleDeleteFile = (absPath: string) => {
    try {
      setVfs((prev) => removeNode(prev, absPath, true));
      if (openTabs.includes(absPath)) closeTab(absPath);
    } catch {}
  };

  const handleTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = termInput.trim();
    if (!cmd) return;
    const res = executeShellLine(cmd, {
      vfs,
      cwd,
      userName: settings.userName,
      hostname: settings.hostname,
      history: [],
      installedExtra,
      uptimeSec,
    });
    setVfs(res.vfs);
    setCwd(res.cwd);
    setInstalledExtra(res.installedExtra);
    if (res.effects.some((ef) => ef.type === 'clear')) {
      setTermLines([]);
    } else {
      setTermLines((prev) => [
        ...prev,
        `$ ${cmd}`,
        ...(res.output ? [res.output] : []),
      ]);
      for (const eff of res.effects) {
        if (eff.type === 'runRemoteCode') {
          const src = readFile(res.vfs, eff.filePath) ?? '';
          void executeCodeUniversal({
            filePath: eff.filePath,
            source: src,
            stdin: stdinText,
            mode: eff.languageId === 'python' || eff.languageId === 'sql' ? 'cloud' : settings.compilerMode,
            customServerUrl: settings.customCompilerUrl,
            languageId: eff.languageId,
            runBash: () => '',
          }).then((codeRes) => {
            setTermLines((prev) => [
              ...prev,
              `[${codeRes.language} • exit ${codeRes.exitCode} • ${codeRes.durationMs}ms]`,
              codeRes.output,
            ]);
          });
        } else if (eff.type === 'gitClone') {
          void cloneGitHubRepo(eff.url, eff.destDir, res.vfs).then((cloneRes) => {
            setVfs(cloneRes.vfs);
            setTermLines((prev) => [...prev, cloneRes.output]);
          });
        } else if (eff.type === 'httpCurl') {
          void runCurlHttp(eff.url).then((httpOut) => {
            setTermLines((prev) => [...prev, httpOut]);
          });
        }
      }
    }
    setTermInput('');
  };

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const allPaths = findNodes(vfs, '/home/ubuntu');
    const matches: { path: string; lineNo: number; snippet: string }[] = [];
    for (const p of allPaths) {
      const txt = buffers[p] ?? readFile(vfs, p);
      if (txt === null) continue;
      const lines = txt.split('\n');
      lines.forEach((line, idx) => {
        if (line.toLowerCase().includes(q) && matches.length < 30) {
          matches.push({ path: p, lineNo: idx + 1, snippet: line.trim() });
        }
      });
    }
    return matches;
  }, [searchQuery, vfs, buffers]);

  const renderTree = (dirPath: string, depth = 0): React.ReactNode => {
    const node = getNode(vfs, dirPath);
    if (!node || node.type !== 'dir') return null;
    const items = listDir(vfs, dirPath);

    return items.map((item) => {
      const fullPath = normalizePath(item.name, dirPath);
      if (item.type === 'dir') {
        const isExpanded = Boolean(expandedDirs[fullPath]);
        return (
          <div key={fullPath}>
            <button
              type="button"
              onClick={() =>
                setExpandedDirs((prev) => ({ ...prev, [fullPath]: !prev[fullPath] }))
              }
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                padding: `5px 8px 5px ${8 + depth * 12}px`,
                background: 'transparent',
                border: 'none',
                color: '#CCCCCC',
                fontSize: 12.5,
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <Folder size={13} color="#D4A359" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {item.name}
              </span>
            </button>
            {isExpanded && renderTree(fullPath, depth + 1)}
          </div>
        );
      }

      const isActive = fullPath === activeTab;
      return (
        <div
          key={fullPath}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: `4px 8px 4px ${20 + depth * 12}px`,
            background: isActive ? '#37373D' : 'transparent',
          }}
        >
          <button
            type="button"
            onClick={() => openFileTab(fullPath)}
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'transparent',
              border: 'none',
              color: isActive ? '#FFFFFF' : '#CCCCCC',
              fontSize: 12.5,
              textAlign: 'left',
              minWidth: 0,
              cursor: 'pointer',
            }}
          >
            <FileCode2 size={13} color={extColor(fullPath)} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {item.name}
            </span>
          </button>
          <button
            type="button"
            onClick={() => handleDeleteFile(fullPath)}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#858585',
              cursor: 'pointer',
              padding: 2,
              flexShrink: 0,
            }}
            title={`Excluir ${item.name}`}
          >
            <Trash2 size={12} />
          </button>
        </div>
      );
    });
  };

  return (
    <div
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          handleSaveActive();
        } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          void handleRunActive();
        }
      }}
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        background: '#1E1E1E',
        color: '#D4D4D4',
      }}
    >
      {/* Topo estilo VS Code: Abas + Salvar/Executar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          background: '#252526',
          borderBottom: '1px solid #333333',
          minHeight: 38,
        }}
      >
        <div
          style={{
            flex: 1,
            display: 'flex',
            overflowX: 'auto',
            alignItems: 'stretch',
            minWidth: 0,
          }}
        >
          {openTabs.map((tabPath) => {
            const name = tabPath.split('/').pop() || tabPath;
            const active = tabPath === activeTab;
            const dirty = Boolean(dirtyTabs[tabPath]);
            return (
              <div
                key={tabPath}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '0 8px 0 10px',
                  height: 38,
                  background: active ? '#1E1E1E' : '#2D2D2D',
                  borderRight: '1px solid #252526',
                  borderTop: active ? `2px solid ${statusBarBg}` : '2px solid transparent',
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab(tabPath)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: active ? '#FFFFFF' : '#9CA3AF',
                    fontSize: 12.5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: extColor(tabPath),
                      flexShrink: 0,
                    }}
                  />
                  <span>{name}</span>
                  {dirty && <span style={{ color: '#FBBF24' }}>●</span>}
                </button>
                <button
                  type="button"
                  onClick={() => closeTab(tabPath)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#9CA3AF',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    padding: 2,
                  }}
                  aria-label={`Fechar ${name}`}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 4, padding: '0 6px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setShowFindReplace((v) => !v)}
            style={{
              background: showFindReplace ? '#007ACC' : '#323233',
              color: '#FFFFFF',
              border: '1px solid #444',
              borderRadius: 6,
              padding: '5px 7px',
              fontSize: 12,
              display: 'inline-flex',
              alignItems: 'center',
              cursor: 'pointer',
            }}
            title="Buscar e Substituir no arquivo"
          >
            <Search size={13} />
          </button>
          <button
            type="button"
            onClick={() => setShowLangPicker((v) => !v)}
            style={{
              background: showLangPicker ? '#007ACC' : '#323233',
              color: '#FFFFFF',
              border: '1px solid #444',
              borderRadius: 6,
              padding: '5px 7px',
              fontSize: 12,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
              cursor: 'pointer',
            }}
            title="Criar arquivo em qualquer linguagem"
          >
            <FilePlus2 size={13} />
          </button>
          <button
            type="button"
            onClick={handleSaveActive}
            style={{
              background: '#323233',
              color: savedNotice ? '#4ADE80' : '#E5E7EB',
              border: '1px solid #444',
              borderRadius: 6,
              padding: '5px 8px',
              fontSize: 12,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
            title="Salvar arquivo"
          >
            <Save size={13} />
            {savedNotice ? 'OK' : 'Salvar'}
          </button>
          <button
            type="button"
            onClick={handleRunActive}
            disabled={isRunning}
            style={{
              background: '#16A34A',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 6,
              padding: '5px 9px',
              fontSize: 12,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              cursor: 'pointer',
            }}
            title="Executar código"
          >
            <Play size={13} /> {isRunning ? '...' : 'Run'}
          </button>
        </div>
      </div>

      {showLangPicker && (
        <div
          style={{
            padding: 8,
            background: '#252526',
            borderBottom: '1px solid #3C3C3C',
            maxHeight: 170,
            overflowY: 'auto',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: '#E5E7EB' }}>
              NOVO ARQUIVO (25+ LINGUAGENS PRONTAS):
            </span>
            <button
              type="button"
              onClick={() => setShowLangPicker(false)}
              style={{ background: 'transparent', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}
            >
              <X size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {LANGUAGE_CATALOG.map((spec) => (
              <button
                key={spec.id}
                type="button"
                onClick={() => handleCreateTemplate(spec)}
                style={{
                  background: '#323233',
                  color: '#E5E7EB',
                  border: '1px solid #444',
                  borderRadius: 5,
                  padding: '4px 8px',
                  fontSize: 11.5,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                }}
              >
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: spec.color }} />
                {spec.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Corpo: Activity Bar + Sidebar + Editor */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
        {/* Activity Bar esquerda */}
        <aside
          style={{
            width: 40,
            background: '#333333',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            paddingTop: 6,
            gap: 6,
            borderRight: '1px solid #252526',
            flexShrink: 0,
          }}
        >
          {[
            { id: 'explorer' as const, icon: Files, label: 'Explorador' },
            { id: 'search' as const, icon: Search, label: 'Buscar' },
            { id: 'git' as const, icon: GitBranch, label: 'Source Control (Git)' },
            { id: 'extensions' as const, icon: Blocks, label: 'Extensões' },
          ].map((btn) => {
            const Icon = btn.icon;
            const active = sidebarView === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setSidebarView(active ? null : btn.id)}
                title={btn.label}
                style={{
                  width: 36,
                  height: 36,
                  background: 'transparent',
                  border: 'none',
                  borderLeft: active ? '2px solid #FFFFFF' : '2px solid transparent',
                  color: active ? '#FFFFFF' : '#858585',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Icon size={19} />
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setPanelOpen((v) => !v);
              setPanelTab('terminal');
            }}
            title="Alternar Terminal / Saída"
            style={{
              marginTop: 'auto',
              marginBottom: 8,
              width: 36,
              height: 36,
              background: 'transparent',
              border: 'none',
              color: panelOpen ? '#FFFFFF' : '#858585',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <TerminalIcon size={18} />
          </button>
        </aside>

        {/* Sidebar Drawer Mobile */}
        {sidebarView && (
          <div
            style={{
              position: 'absolute',
              left: 40,
              top: 0,
              bottom: 0,
              width: 'min(265px, calc(100% - 40px))',
              background: '#252526',
              borderRight: '1px solid #3C3C3C',
              zIndex: 15,
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '6px 0 18px rgba(0,0,0,0.45)',
            }}
          >
            {sidebarView === 'explorer' && (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 10px',
                    borderBottom: '1px solid #333333',
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: 0.6,
                    color: '#BBBBBB',
                  }}
                >
                  <span>EXPLORADOR (/HOME/UBUNTU)</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => {
                        const base = '/home/ubuntu/Projetos/app_template.html';
                        const code = '<!DOCTYPE html>\n<html lang="pt-BR">\n<body style="font-family:sans-serif;background:#0f172a;color:#f8fafc;padding:24px">\n  <h2>Novo Projeto Web Ubuntu</h2>\n  <button onclick="alert(\'Funcionando!\')">Clique</button>\n</body>\n</html>\n';
                        setVfs((prev) => ensureDirAndWrite(prev, base, code));
                        openFileTab(base);
                        setSidebarView(null);
                      }}
                      style={{ background: '#007ACC', border: 'none', color: '#FFFFFF', borderRadius: 4, padding: '1px 5px', fontSize: 10.5, cursor: 'pointer' }}
                      title="Criar projeto HTML Template"
                    >
                      +Tpl
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewItemMode(newItemMode === 'file' ? null : 'file')}
                      style={{ background: 'transparent', border: 'none', color: '#CCCCCC', cursor: 'pointer' }}
                      title="Novo arquivo"
                    >
                      <FilePlus2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewItemMode(newItemMode === 'dir' ? null : 'dir')}
                      style={{ background: 'transparent', border: 'none', color: '#CCCCCC', cursor: 'pointer' }}
                      title="Nova pasta"
                    >
                      <FolderPlus size={14} />
                    </button>
                  </div>
                </div>

                {newItemMode && (
                  <form
                    onSubmit={handleCreateItem}
                    style={{
                      display: 'flex',
                      gap: 4,
                      padding: 6,
                      borderBottom: '1px solid #333333',
                      background: '#1E1E1E',
                    }}
                  >
                    <input
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder={newItemMode === 'dir' ? 'pasta/sub' : 'ex: calc.py'}
                      autoFocus
                      autoCapitalize="off"
                      autoCorrect="off"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        background: '#3C3C3C',
                        color: '#FFFFFF',
                        border: '1px solid #007ACC',
                        borderRadius: 4,
                        padding: '4px 6px',
                        fontSize: 16,
                      }}
                    />
                    <button
                      type="submit"
                      style={{
                        background: '#007ACC',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 4,
                        padding: '0 8px',
                        fontSize: 12,
                      }}
                    >
                      OK
                    </button>
                  </form>
                )}

                <div style={{ flex: 1, overflowY: 'auto', padding: '4px 0' }}>
                  {renderTree('/home/ubuntu')}
                </div>
              </>
            )}

            {sidebarView === 'search' && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 8, gap: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#BBBBBB' }}>BUSCAR NO PROJETO</div>
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar texto nos arquivos..."
                  autoCapitalize="off"
                  autoCorrect="off"
                  style={{
                    background: '#3C3C3C',
                    color: '#FFFFFF',
                    border: '1px solid #444',
                    borderRadius: 4,
                    padding: '6px 8px',
                    fontSize: 16,
                  }}
                />
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {searchHits.map((hit, idx) => (
                    <button
                      key={`${hit.path}:${hit.lineNo}:${idx}`}
                      type="button"
                      onClick={() => openFileTab(hit.path)}
                      style={{
                        background: '#2D2D30',
                        border: 'none',
                        borderRadius: 4,
                        padding: 6,
                        textAlign: 'left',
                        color: '#D4D4D4',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: 11.5, color: '#60A5FA', fontWeight: 600 }}>
                        {hit.path.replace('/home/ubuntu/', '')}:{hit.lineNo}
                      </div>
                      <div
                        className="mono"
                        style={{
                          fontSize: 11,
                          color: '#9CA3AF',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {hit.snippet}
                      </div>
                    </button>
                  ))}
                  {searchQuery.trim() && searchHits.length === 0 && (
                    <div style={{ fontSize: 12, color: '#858585', padding: 6 }}>
                      Nenhum resultado encontrado.
                    </div>
                  )}
                </div>
              </div>
            )}

            {sidebarView === 'git' && (() => {
              const activeDir = activeTab.slice(0, activeTab.lastIndexOf('/')) || '/home/ubuntu';
              const detectedRoot =
                findGitRoot(vfs, activeDir) ??
                findGitRoot(vfs, '/home/ubuntu/Projetos') ??
                findGitRoot(vfs, gitRepoDir);
              const gitStatus = detectedRoot
                ? runGitCommand(['status'], vfs, detectedRoot, settings.userName).output
                : '';
              const gitDiff = detectedRoot
                ? runGitCommand(['diff'], vfs, detectedRoot, settings.userName).output
                : '';
              const gitBranches = detectedRoot
                ? runGitCommand(['branch'], vfs, detectedRoot, settings.userName).output.split('\n')
                : [];
              const gitLog = detectedRoot
                ? runGitCommand(['log'], vfs, detectedRoot, settings.userName).output
                : '';

              return (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 8, gap: 8, overflowY: 'auto' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#BBBBBB' }}>
                    SOURCE CONTROL (GIT)
                  </div>
                  {!detectedRoot ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ fontSize: 12, color: '#9CA3AF' }}>
                        Nenhum repositório Git ativo nesta pasta.
                      </div>
                      <input
                        value={gitRepoDir}
                        onChange={(e) => setGitRepoDir(e.target.value)}
                        style={{
                          background: '#3C3C3C',
                          color: '#fff',
                          border: '1px solid #444',
                          borderRadius: 4,
                          padding: '5px 7px',
                          fontSize: 16,
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const res = runGitCommand(['init'], vfs, gitRepoDir || '/home/ubuntu', settings.userName);
                          setVfs(res.vfs);
                          setGitNotice(res.output);
                        }}
                        style={{
                          background: '#007ACC',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 4,
                          padding: '7px 10px',
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Inicializar Git (git init)
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="mono" style={{ fontSize: 11, color: '#60A5FA' }}>
                        Repo: {detectedRoot}
                      </div>
                      <input
                        value={gitCommitMsg}
                        onChange={(e) => setGitCommitMsg(e.target.value)}
                        placeholder="Mensagem do commit..."
                        style={{
                          background: '#3C3C3C',
                          color: '#fff',
                          border: '1px solid #444',
                          borderRadius: 4,
                          padding: '6px 8px',
                          fontSize: 16,
                        }}
                      />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => {
                            const res = runGitCommand(['add', '.'], vfs, detectedRoot, settings.userName);
                            setVfs(res.vfs);
                            setGitNotice('Todos os arquivos preparados (git add .).');
                          }}
                          style={{
                            flex: 1,
                            background: '#323233',
                            color: '#fff',
                            border: '1px solid #555',
                            borderRadius: 4,
                            padding: '6px 8px',
                            fontSize: 11.5,
                            cursor: 'pointer',
                          }}
                        >
                          Stage All
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const staged = runGitCommand(['add', '.'], vfs, detectedRoot, settings.userName);
                            const committed = runGitCommand(
                              ['commit', '-m', gitCommitMsg || 'Atualização VS Code'],
                              staged.vfs,
                              detectedRoot,
                              settings.userName,
                            );
                            setVfs(committed.vfs);
                            setGitCommitMsg('');
                            setGitNotice(committed.output);
                          }}
                          style={{
                            flex: 1,
                            background: '#16A34A',
                            color: '#fff',
                            border: 'none',
                            borderRadius: 4,
                            padding: '6px 8px',
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Commit
                        </button>
                      </div>

                      {gitNotice && (
                        <div className="mono" style={{ fontSize: 11, color: '#86EFAC', background: '#18181B', padding: 6, borderRadius: 4 }}>
                          {gitNotice}
                        </div>
                      )}

                      <div className="mono" style={{ fontSize: 11, color: '#D4D4D4', background: '#1E1E1E', padding: 6, borderRadius: 4, whiteSpace: 'pre-wrap' }}>
                        {gitStatus}
                      </div>

                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          value={gitBranchInput}
                          onChange={(e) => setGitBranchInput(e.target.value)}
                          placeholder="Nova branch..."
                          style={{
                            flex: 1,
                            minWidth: 0,
                            background: '#3C3C3C',
                            color: '#fff',
                            border: '1px solid #444',
                            borderRadius: 4,
                            padding: '4px 6px',
                            fontSize: 16,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!gitBranchInput.trim()) return;
                            const res = runGitCommand(
                              ['checkout', '-b', gitBranchInput.trim()],
                              vfs,
                              detectedRoot,
                              settings.userName,
                            );
                            setVfs(res.vfs);
                            setGitBranchInput('');
                            setGitNotice(res.output);
                          }}
                          style={{ background: '#007ACC', color: '#fff', border: 'none', borderRadius: 4, padding: '0 8px', fontSize: 11.5 }}
                        >
                          Criar
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {gitBranches.map((rawB) => {
                          const isCurrent = rawB.startsWith('* ');
                          const name = rawB.replace(/^\*?\s+/, '').trim();
                          if (!name) return null;
                          return (
                            <button
                              key={name}
                              type="button"
                              onClick={() => {
                                const res = runGitCommand(['checkout', name], vfs, detectedRoot, settings.userName);
                                setVfs(res.vfs);
                                setGitNotice(res.output);
                              }}
                              style={{
                                background: isCurrent ? '#007ACC' : '#2D2D30',
                                color: '#fff',
                                border: '1px solid #444',
                                borderRadius: 4,
                                padding: '3px 7px',
                                fontSize: 11,
                              }}
                            >
                              {isCurrent ? `* ${name}` : name}
                            </button>
                          );
                        })}
                      </div>

                      {gitDiff && !gitDiff.startsWith('(sem diferenças') && (
                        <div className="mono" style={{ fontSize: 10.5, background: '#181818', padding: 6, borderRadius: 4, whiteSpace: 'pre-wrap' }}>
                          {gitDiff.split('\n').map((ln, idx) => (
                            <div
                              key={idx}
                              style={{
                                color: ln.startsWith('+ ') ? '#86EFAC' : ln.startsWith('- ') ? '#FCA5A5' : '#9CA3AF',
                              }}
                            >
                              {ln}
                            </div>
                          ))}
                        </div>
                      )}

                      {gitLog && !gitLog.startsWith('fatal:') && (
                        <div className="mono" style={{ fontSize: 10.5, color: '#9CA3AF', whiteSpace: 'pre-wrap' }}>
                          {gitLog}
                        </div>
                      )}

                      <div style={{ borderTop: '1px solid #3C3C3C', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <strong style={{ fontSize: 11, color: '#93C5FD' }}>GITHUB PUSH DIRETO (PAT)</strong>
                        <input
                          value={ghSync.repo}
                          onChange={(e) => setGhSync((s) => ({ ...s, repo: e.target.value }))}
                          placeholder="usuario/repositorio"
                          autoCapitalize="off"
                          style={{ background: '#3C3C3C', color: '#fff', border: '1px solid #444', borderRadius: 4, padding: '4px 6px', fontSize: 16 }}
                        />
                        <input
                          value={ghSync.branch}
                          onChange={(e) => setGhSync((s) => ({ ...s, branch: e.target.value }))}
                          placeholder="branch (ex: main)"
                          autoCapitalize="off"
                          style={{ background: '#3C3C3C', color: '#fff', border: '1px solid #444', borderRadius: 4, padding: '4px 6px', fontSize: 16 }}
                        />
                        <input
                          type="password"
                          value={ghSync.token}
                          onChange={(e) => setGhSync((s) => ({ ...s, token: e.target.value }))}
                          placeholder="GitHub Token (ghp_...)"
                          style={{ background: '#3C3C3C', color: '#fff', border: '1px solid #444', borderRadius: 4, padding: '4px 6px', fontSize: 16 }}
                        />
                        <button
                          type="button"
                          disabled={pushingGh}
                          onClick={async () => {
                            setPushingGh(true);
                            const relPath = activeTab.replace(/^\/home\/ubuntu\/Projetos\//, '').replace(/^\/home\/ubuntu\//, '');
                            const res = await pushFileToGitHub({
                              repo: ghSync.repo,
                              branch: ghSync.branch,
                              filePathInRepo: relPath,
                              content: currentCode,
                              message: gitCommitMsg || `Update ${relPath}`,
                              token: ghSync.token,
                            });
                            setGitNotice(res.message);
                            setPushingGh(false);
                          }}
                          style={{
                            background: '#2563EB',
                            color: '#fff',
                            border: 'none',
                            borderRadius: 4,
                            padding: '6px 8px',
                            fontSize: 11.5,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {pushingGh ? 'Enviando...' : `Push '${activeTab.split('/').pop()}'`}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {sidebarView === 'extensions' && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 8, gap: 8, overflowY: 'auto' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#BBBBBB' }}>EXTENSÕES INSTALADAS</div>
                {extensions.map((ext) => (
                  <div
                    key={ext.id}
                    style={{
                      background: '#2D2D30',
                      borderRadius: 6,
                      padding: 8,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 12.5, color: '#FFFFFF' }}>{ext.name}</strong>
                      <button
                        type="button"
                        onClick={() =>
                          setExtensions((prev) =>
                            prev.map((e) => (e.id === ext.id ? { ...e, enabled: !e.enabled } : e)),
                          )
                        }
                        style={{
                          background: ext.enabled ? '#007ACC' : '#444444',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: 4,
                          padding: '2px 7px',
                          fontSize: 11,
                          cursor: 'pointer',
                        }}
                      >
                        {ext.enabled ? 'Ativa' : 'Ativar'}
                      </button>
                    </div>
                    <div style={{ fontSize: 11, color: '#9CA3AF' }}>{ext.publisher}</div>
                    <div style={{ fontSize: 11.5, color: '#D4D4D4' }}>{ext.description}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Área do Editor + Quick Bar */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
          {showFindReplace && (
            <div
              style={{
                display: 'flex',
                gap: 5,
                padding: '6px 8px',
                background: '#252526',
                borderBottom: '1px solid #3C3C3C',
                flexWrap: 'wrap',
              }}
            >
              <input
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
                placeholder="Buscar..."
                autoCapitalize="off"
                style={{ flex: 1, minWidth: 100, background: '#3C3C3C', color: '#fff', border: '1px solid #555', borderRadius: 4, padding: '4px 6px', fontSize: 16 }}
              />
              <input
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="Substituir..."
                autoCapitalize="off"
                style={{ flex: 1, minWidth: 100, background: '#3C3C3C', color: '#fff', border: '1px solid #555', borderRadius: 4, padding: '4px 6px', fontSize: 16 }}
              />
              <button
                type="button"
                onClick={() => {
                  if (!findText) return;
                  handleCodeChange(currentCode.replace(findText, replaceText));
                }}
                style={{ background: '#007ACC', color: '#fff', border: 'none', borderRadius: 4, padding: '4px 8px', fontSize: 11.5 }}
              >
                1x
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!findText) return;
                  handleCodeChange(currentCode.split(findText).join(replaceText));
                }}
                style={{ background: '#16A34A', color: '#fff', border: 'none', borderRadius: 4, padding: '4px 8px', fontSize: 11.5 }}
              >
                Tudo ({findText ? Math.max(0, currentCode.split(findText).length - 1) : 0})
              </button>
            </div>
          )}

          {/* Breadcrumb + Atalhos de símbolos */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              background: '#1E1E1E',
              borderBottom: '1px solid #2D2D2D',
              overflowX: 'auto',
            }}
          >
            <span
              className="mono"
              style={{ fontSize: 11, color: '#858585', marginRight: 6, flexShrink: 0 }}
            >
              {activeTab.replace('/home/ubuntu/', '~/')}
            </span>
            {QUICK_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                className="mono"
                onClick={() => insertSymbol(sym)}
                style={{
                  background: '#2D2D30',
                  color: '#E5E7EB',
                  border: '1px solid #3E3E42',
                  borderRadius: 4,
                  padding: '3px 7px',
                  fontSize: 12,
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              >
                {sym === '    ' ? 'Tab' : sym}
              </button>
            ))}
          </div>

          {/* Gutter de Linhas + Highlight Overlay + Textarea */}
          <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
            <div
              ref={gutterRef}
              className="mono"
              style={{
                width: 34,
                padding: '10px 4px',
                background: '#1E1E1E',
                color: '#858585',
                borderRight: '1px solid #2D2D2D',
                fontSize: 12,
                lineHeight: '24px',
                textAlign: 'right',
                userSelect: 'none',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx + 1}>{idx + 1}</div>
              ))}
            </div>

            <div style={{ flex: 1, position: 'relative', minWidth: 0, minHeight: 0, background: '#1E1E1E', overflow: 'hidden' }}>
              <pre
                ref={highlightRef}
                aria-hidden="true"
                className="mono"
                style={{
                  position: 'absolute',
                  inset: 0,
                  margin: 0,
                  padding: '10px 10px',
                  fontSize: 16,
                  lineHeight: '24px',
                  whiteSpace: 'pre',
                  tabSize: 4,
                  overflow: 'hidden',
                  pointerEvents: 'none',
                  color: '#D4D4D4',
                }}
              >
                {renderHighlightedCode(currentCode)}
              </pre>

              <textarea
                ref={editorRef}
                className="mono"
                value={currentCode}
                wrap="off"
                onChange={(e) => {
                  handleCodeChange(e.target.value);
                  updateCursor();
                }}
                onScroll={() => {
                  if (!editorRef.current) return;
                  if (highlightRef.current) {
                    highlightRef.current.scrollTop = editorRef.current.scrollTop;
                    highlightRef.current.scrollLeft = editorRef.current.scrollLeft;
                  }
                  if (gutterRef.current) {
                    gutterRef.current.scrollTop = editorRef.current.scrollTop;
                  }
                }}
                onKeyDown={(e) => {
                  const el = editorRef.current;
                  if (!el) return;
                  if (e.key === 'Tab') {
                    e.preventDefault();
                    insertSymbol('    ');
                  } else if (e.key === 'Enter') {
                    const start = el.selectionStart ?? currentCode.length;
                    const end = el.selectionEnd ?? currentCode.length;
                    const lineStart = currentCode.lastIndexOf('\n', start - 1) + 1;
                    const currentLineBeforeCursor = currentCode.slice(lineStart, start);
                    const baseIndent = currentLineBeforeCursor.match(/^[\t ]*/)?.[0] ?? '';
                    const extra = /[:{]\s*$/.test(currentLineBeforeCursor) ? '    ' : '';
                    if (baseIndent || extra) {
                      e.preventDefault();
                      const insertion = `\n${baseIndent}${extra}`;
                      const next = currentCode.slice(0, start) + insertion + currentCode.slice(end);
                      handleCodeChange(next);
                      const nextPos = start + insertion.length;
                      window.requestAnimationFrame(() => {
                        el.focus();
                        el.setSelectionRange(nextPos, nextPos);
                        updateCursor();
                      });
                    }
                  }
                }}
                onClick={updateCursor}
                onKeyUp={updateCursor}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  border: 'none',
                  outline: 'none',
                  resize: 'none',
                  padding: '10px 10px',
                  background: 'transparent',
                  color: 'transparent',
                  caretColor: '#FFFFFF',
                  fontSize: 16,
                  lineHeight: '24px',
                  whiteSpace: 'pre',
                  tabSize: 4,
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Painel Inferior Retrátil: Saída / Terminal Integrado */}
      {panelOpen && (
        <div
          style={{
            height: runResult?.isHtmlPreview && panelTab === 'output' ? 235 : 185,
            background: '#181818',
            borderTop: '1px solid #333333',
            display: 'flex',
            flexDirection: 'column',
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '4px 10px',
              background: '#252526',
              borderBottom: '1px solid #333333',
            }}
          >
            <div style={{ display: 'flex', gap: 12 }}>
              <button
                type="button"
                onClick={() => setPanelTab('output')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderBottom: panelTab === 'output' ? `2px solid ${statusBarBg}` : '2px solid transparent',
                  color: panelTab === 'output' ? '#FFFFFF' : '#9CA3AF',
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '3px 2px',
                  cursor: 'pointer',
                }}
              >
                SAÍDA
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('terminal')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderBottom: panelTab === 'terminal' ? `2px solid ${statusBarBg}` : '2px solid transparent',
                  color: panelTab === 'terminal' ? '#FFFFFF' : '#9CA3AF',
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '3px 2px',
                  cursor: 'pointer',
                }}
              >
                TERMINAL
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('stdin')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  borderBottom: panelTab === 'stdin' ? `2px solid ${statusBarBg}` : '2px solid transparent',
                  color: panelTab === 'stdin' ? '#FFFFFF' : '#9CA3AF',
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '3px 2px',
                  cursor: 'pointer',
                }}
              >
                ENTRADA (STDIN)
              </button>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              style={{ background: 'transparent', border: 'none', color: '#9CA3AF', cursor: 'pointer' }}
              aria-label="Minimizar painel"
            >
              <X size={14} />
            </button>
          </div>

          {panelTab === 'output' ? (
            runResult?.isHtmlPreview && runResult.htmlContent !== undefined ? (
              <iframe
                title="VS Code HTML Preview"
                sandbox="allow-scripts"
                srcDoc={runResult.htmlContent}
                style={{ width: '100%', flex: 1, border: 'none', background: '#fff' }}
              />
            ) : (
              <div
                className="mono"
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: 10,
                  fontSize: 12.5,
                  color: runResult?.isError ? '#FCA5A5' : '#86EFAC',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {runResult
                  ? `[${runResult.language} • exit ${runResult.exitCode} • ${runResult.durationMs}ms]\n${runResult.output}`
                  : 'Clique em "▶ Run" acima para executar o arquivo atual.'}
              </div>
            )
          ) : panelTab === 'stdin' ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 8, gap: 6 }}>
              <span style={{ fontSize: 11, color: '#9CA3AF' }}>
                Digite aqui a entrada padrão (stdin) enviada para scanf / cin / input() / Scanner:
              </span>
              <textarea
                className="mono"
                value={stdinText}
                onChange={(e) => setStdinText(e.target.value)}
                placeholder="Ex: Ubuntu 26.04"
                style={{
                  flex: 1,
                  background: '#1E1E1E',
                  color: '#D4D4D4',
                  border: '1px solid #3C3C3C',
                  borderRadius: 4,
                  padding: 8,
                  fontSize: 16,
                  resize: 'none',
                }}
              />
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 8 }}>
              <div
                className="mono"
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  fontSize: 12,
                  color: '#D4D4D4',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {termLines.join('\n')}
              </div>
              <form onSubmit={handleTerminalSubmit} style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <span className="mono" style={{ color: '#4ADE80', fontSize: 12.5, alignSelf: 'center' }}>
                  $
                </span>
                <input
                  value={termInput}
                  onChange={(e) => setTermInput(e.target.value)}
                  placeholder="python3 ola.py | node Projetos/app.js | ls"
                  autoCapitalize="off"
                  autoCorrect="off"
                  style={{
                    flex: 1,
                    background: '#252526',
                    color: '#FFFFFF',
                    border: '1px solid #3C3C3C',
                    borderRadius: 4,
                    padding: '4px 8px',
                    fontSize: 16,
                  }}
                />
              </form>
            </div>
          )}
        </div>
      )}

      {/* Status Bar clássica do VS Code */}
      <footer
        style={{
          height: 22,
          background: statusBarBg,
          color: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 10px',
          fontSize: 11,
          flexShrink: 0,
        }}
      >
        <span>main • Ubuntu 26.04</span>
        <span>
          Ln {cursorInfo.line}, Col {cursorInfo.col} • UTF-8 • {langLabel(currentLang, activeTab)}
        </span>
      </footer>
    </div>
  );
}
