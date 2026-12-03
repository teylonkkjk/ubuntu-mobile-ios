import { FilePlus2, Play, Save, Terminal as StdinIcon, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type CodeRunResult, detectLanguage, executeCodeUniversal } from '../os/codeRunner';
import { findLanguageByPath, LANGUAGE_CATALOG, type LanguageSpec } from '../os/remoteCompiler';
import { executeShellLine } from '../os/shellEngine';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, normalizePath, readFile, writeFile, type VfsNode } from '../os/vfs';
import { bundleLocalHtml } from '../os/webBundler';

const QUICK_SYMBOLS = ['    ', '()', '{}', '[]', '=', ':', ';', '"', "'", '#'];

function ensureDirAndWrite(vfs: VfsNode, absPath: string, content: string): VfsNode {
  const norm = normalizePath(absPath, '/home/ubuntu');
  const lastSlash = norm.lastIndexOf('/');
  const parentDir = lastSlash > 0 ? norm.slice(0, lastSlash) : '/';
  const withDir = parentDir !== '/' ? mkdir(vfs, parentDir, true) : vfs;
  return writeFile(withDir, norm, content, false);
}

export function EditorApp({ initialPath }: { initialPath?: string }) {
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

  const initialTarget = normalizePath(initialPath || '/home/ubuntu/ola.py', cwd);
  const [filePath, setFilePath] = useState(initialTarget);
  const [content, setContent] = useState(() => readFile(vfs, initialTarget) ?? '');
  const [stdinText, setStdinText] = useState('');
  const [showStdin, setShowStdin] = useState(false);
  const [showNewLangs, setShowNewLangs] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<CodeRunResult | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastInitialRef = useRef<string | undefined>(initialPath);

  useEffect(() => {
    const target = normalizePath(initialPath || '/home/ubuntu/ola.py', '/home/ubuntu');
    if (lastInitialRef.current === initialPath && filePath === target) return;
    lastInitialRef.current = initialPath;
    setFilePath(target);
    setContent(readFile(vfs, target) ?? '');
    setRunResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  const knownFiles = useMemo(() => {
    const all = findNodes(vfs, '/home/ubuntu');
    return all.filter((p) => p !== '/home/ubuntu' && readFile(vfs, p) !== null);
  }, [vfs]);

  const openExistingFile = (path: string) => {
    const norm = normalizePath(path, '/home/ubuntu');
    setFilePath(norm);
    setContent(readFile(vfs, norm) ?? '');
    setRunResult(null);
  };

  const handleCreateFromLanguage = (spec: LanguageSpec) => {
    const target = `/home/ubuntu/Projetos/${spec.defaultFilename}`;
    setFilePath(target);
    setContent(spec.templateCode);
    setVfs((prev) => ensureDirAndWrite(prev, target, spec.templateCode));
    setRunResult(null);
    setShowNewLangs(false);
  };

  const handleSave = () => {
    try {
      const norm = normalizePath(filePath, cwd);
      setFilePath(norm);
      setVfs((prev) => ensureDirAndWrite(prev, norm, content));
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 1500);
    } catch (err) {
      setRunResult({
        output: err instanceof Error ? err.message : String(err),
        isError: true,
        exitCode: 1,
        durationMs: 1,
        language: 'Editor',
      });
    }
  };

  const handleRun = async () => {
    if (isRunning) return;
    setIsRunning(true);
    try {
      const norm = normalizePath(filePath, cwd);
      setFilePath(norm);
      let workingVfs = ensureDirAndWrite(vfs, norm, content);
      let workingCwd = cwd;
      let workingExtra = installedExtra;

      const result = await executeCodeUniversal({
        filePath: norm,
        source: content,
        stdin: stdinText,
        mode: settings.compilerMode,
        customServerUrl: settings.customCompilerUrl,
        runBash: (bashScript) => {
          const outLines: string[] = [];
          for (const raw of bashScript.split(/\r?\n/)) {
            const t = raw.trim();
            if (!t || t.startsWith('#')) continue;
            const res = executeShellLine(t, {
              vfs: workingVfs,
              cwd: workingCwd,
              userName: settings.userName,
              hostname: settings.hostname,
              history: [],
              installedExtra: workingExtra,
              uptimeSec,
            });
            workingVfs = res.vfs;
            workingCwd = res.cwd;
            workingExtra = res.installedExtra;
            if (res.output) outLines.push(res.output);
          }
          return outLines.join('\n');
        },
      });

      setVfs(workingVfs);
      setCwd(workingCwd);
      setInstalledExtra(workingExtra);
      if (result.isHtmlPreview) {
        setRunResult({ ...result, htmlContent: bundleLocalHtml(workingVfs, norm) || result.htmlContent });
      } else {
        setRunResult(result);
      }
    } catch (err) {
      setRunResult({
        output: err instanceof Error ? err.message : String(err),
        isError: true,
        exitCode: 1,
        durationMs: 1,
        language: 'Erro',
      });
    } finally {
      setIsRunning(false);
    }
  };

  const insertAtCursor = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setContent((c) => c + token);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = content.slice(0, start) + token + content.slice(end);
    setContent(next);
    const cursorPos =
      token.length === 2 && (token === '()' || token === '{}' || token === '[]')
        ? start + 1
        : start + token.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const remoteSpec = findLanguageByPath(filePath, content);
  const langBadge = remoteSpec ? remoteSpec.runtimeLabel : detectLanguage(filePath, content).toUpperCase();
  const lineCount = content ? content.split('\n').length : 1;

  return (
    <div
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          handleSave();
        } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          void handleRun();
        }
      }}
      style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}
    >
      {/* Seletor rápido de arquivos + Nova Linguagem (25+) */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '6px 10px',
          overflowX: 'auto',
          background: 'var(--yaru-surface)',
          borderBottom: '1px solid var(--yaru-border)',
          alignItems: 'center',
        }}
      >
        <button
          type="button"
          className={`yaru-btn ${showNewLangs ? 'primary' : ''}`}
          style={{ padding: '4px 8px', fontSize: 12, flexShrink: 0 }}
          onClick={() => setShowNewLangs((v) => !v)}
        >
          <FilePlus2 size={13} /> + Linguagem
        </button>
        {knownFiles.slice(0, 12).map((f) => {
          const shortName = f.split('/').pop() || f;
          const active = f === normalizePath(filePath, cwd);
          return (
            <button
              key={f}
              type="button"
              className={`yaru-btn ${active ? 'primary' : ''}`}
              style={{ padding: '4px 9px', fontSize: 12, flexShrink: 0 }}
              onClick={() => openExistingFile(f)}
            >
              {shortName}
            </button>
          );
        })}
      </div>

      {/* Menu 25 Linguagens */}
      {showNewLangs && (
        <div
          style={{
            padding: 10,
            background: '#18181F',
            borderBottom: '1px solid var(--yaru-border)',
            maxHeight: 200,
            overflowY: 'auto',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong style={{ fontSize: 12 }}>Criar arquivo pronto em 25+ linguagens:</strong>
            <button type="button" className="yaru-btn" style={{ padding: '2px 6px' }} onClick={() => setShowNewLangs(false)}>
              <X size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {LANGUAGE_CATALOG.map((spec) => (
              <button
                key={spec.id}
                type="button"
                className="yaru-btn"
                style={{ padding: '5px 9px', fontSize: 11.5 }}
                onClick={() => handleCreateFromLanguage(spec)}
              >
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: spec.color }} />
                {spec.label} ({spec.extensions[0]})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Barra de caminho + Stdin + Salvar / Executar */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '8px 10px',
          background: 'var(--yaru-surface)',
          borderBottom: '1px solid var(--yaru-border)',
          alignItems: 'center',
        }}
      >
        <input
          className="yaru-input mono"
          value={filePath}
          onChange={(e) => setFilePath(e.target.value)}
          style={{ flex: 1, padding: '6px 8px', fontSize: 16 }}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <button
          type="button"
          className={`yaru-btn ${showStdin ? 'primary' : ''}`}
          onClick={() => setShowStdin((v) => !v)}
          title="Entrada stdin"
        >
          <StdinIcon size={14} />
        </button>
        <button type="button" className="yaru-btn" onClick={handleSave}>
          <Save size={14} />
          {savedFlag ? 'Salvo!' : 'Salvar'}
        </button>
        <button type="button" className="yaru-btn primary" onClick={handleRun} disabled={isRunning}>
          <Play size={14} /> {isRunning ? 'Rodando...' : 'Executar'}
        </button>
      </div>

      {showStdin && (
        <div
          style={{
            padding: '6px 10px',
            background: '#1E1B24',
            borderBottom: '1px solid var(--yaru-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <span style={{ fontSize: 11, color: '#9CA3AF' }}>
            Entrada padrão (stdin — usada por input(), scanf(), std::cin, Scanner...):
          </span>
          <textarea
            className="mono"
            rows={2}
            value={stdinText}
            onChange={(e) => setStdinText(e.target.value)}
            placeholder="Ex: 21"
            style={{
              width: '100%',
              background: '#111015',
              color: '#F3F4F6',
              border: '1px solid #374151',
              borderRadius: 6,
              padding: 6,
              fontSize: 16,
              resize: 'none',
            }}
          />
        </div>
      )}

      {/* Barra touch de símbolos */}
      <div
        style={{
          display: 'flex',
          gap: 4,
          padding: '5px 8px',
          overflowX: 'auto',
          background: 'var(--yaru-surface-elevated)',
          borderBottom: '1px solid var(--yaru-border)',
          alignItems: 'center',
        }}
      >
        <span style={{ fontSize: 11, color: 'var(--yaru-text-dim)', marginRight: 4, flexShrink: 0 }}>
          {langBadge} • {lineCount}L
        </span>
        {QUICK_SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            className="yaru-btn mono"
            style={{ padding: '4px 8px', fontSize: 12.5, flexShrink: 0 }}
            onClick={() => insertAtCursor(sym)}
          >
            {sym === '    ' ? 'Tab' : sym}
          </button>
        ))}
      </div>

      <textarea
        ref={textareaRef}
        className="mono"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        style={{
          flex: 1,
          width: '100%',
          border: 'none',
          outline: 'none',
          resize: 'none',
          padding: 12,
          background: 'var(--yaru-bg)',
          color: 'var(--yaru-text)',
          lineHeight: 1.5,
          fontSize: 16,
        }}
      />

      {runResult !== null && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            maxHeight: runResult.isHtmlPreview ? 240 : 200,
            borderTop: '1px solid var(--yaru-border)',
            background: '#1E0818',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '5px 10px',
              background: '#300A24',
              fontSize: 11.5,
              color: '#E5E7EB',
            }}
          >
            <span>
              Saída • <strong>{runResult.language}</strong> •{' '}
              <span style={{ color: runResult.isError ? '#FCA5A5' : '#86EFAC' }}>
                exit {runResult.exitCode}
              </span>{' '}
              ({runResult.durationMs} ms)
            </span>
            <button
              type="button"
              onClick={() => setRunResult(null)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#E5E7EB',
                cursor: 'pointer',
                display: 'inline-flex',
                padding: 2,
              }}
              aria-label="Fechar saída"
            >
              <X size={14} />
            </button>
          </div>

          {runResult.isHtmlPreview && runResult.htmlContent !== undefined ? (
            <iframe
              title="Preview HTML"
              sandbox="allow-scripts"
              srcDoc={runResult.htmlContent}
              style={{
                width: '100%',
                height: 195,
                border: 'none',
                background: '#fff',
              }}
            />
          ) : (
            <div
              className="mono"
              style={{
                overflowY: 'auto',
                padding: 10,
                color: runResult.isError ? '#FCA5A5' : '#86EFAC',
                fontSize: 13,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {runResult.output}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
