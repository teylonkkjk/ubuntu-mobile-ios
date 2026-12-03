import { Download, Plus, Save, Star, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { colorizeTerminalLine } from '../os/ansiRender';
import { executeCodeUniversal, runJavaScript, runPython } from '../os/codeRunner';
import { cloneGitHubRepo, runCurlHttp } from '../os/gitEngine';
import { isPyodideReady, runPythonWasm } from '../os/pyodideRunner';
import { executeShellLine, getAutocompleteSuggestions } from '../os/shellEngine';
import { useUbuntu } from '../os/useUbuntuStore';
import { ISO_DATA, mkdir, readFile, writeFile } from '../os/vfs';
import { unzipVfsFile } from '../os/zipEngine';

interface TermEntry {
  id: string;
  prompt?: string;
  command?: string;
  output: string;
  isBanner?: boolean;
}

interface NanoState {
  filePath: string;
  content: string;
  status?: string;
}

interface TerminalTab {
  id: string;
  title: string;
  cwd: string;
  entries: TermEntry[];
  cmdHistory: string[];
  histIdx: number;
  replLang: 'python' | 'node' | null;
  replDecls: string[];
  nano: NanoState | null;
}

const SNIPPETS_KEY = 'ubuntu_terminal_snippets_v1';

const DEFAULT_SNIPPETS = [
  'neofetch',
  'python3 ola.py',
  'git status',
  'docker ps',
  'ufw status',
];

function loadSnippets(): string[] {
  try {
    const raw = localStorage.getItem(SNIPPETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as string[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return DEFAULT_SNIPPETS;
}

const TOUCH_SHORTCUTS = [
  { label: 'Tab', action: 'tab' },
  { label: 'Ctrl+C', action: 'ctrlc' },
  { label: 'Ctrl+L', action: 'ctrll' },
  { label: '↑', action: 'up' },
  { label: '↓', action: 'down' },
  { label: 'sudo', insert: 'sudo ' },
  { label: '&&', insert: ' && ' },
  { label: '|', insert: ' | ' },
  { label: '>', insert: ' > ' },
  { label: '~/', insert: '~/' },
  { label: 'neofetch', insert: 'neofetch' },
  { label: 'ls -la', insert: 'ls -la' },
  { label: 'nano', insert: 'nano ' },
  { label: 'clear', insert: 'clear' },
];

function createTab(idx: number, initialCwd: string): TerminalTab {
  return {
    id: `term_${Date.now()}_${idx}`,
    title: `bash ${idx}`,
    cwd: initialCwd,
    entries: [
      {
        id: `welcome_${idx}`,
        isBanner: true,
        output: `${ISO_DATA.releaseInfo}\nBash ${ISO_DATA.bashVersion} | ${ISO_DATA.totalPackages} pacotes ISO | Digite 'help', 'nano' ou 'python3'.`,
      },
    ],
    cmdHistory: ['neofetch', 'ls -la', 'cat /etc/os-release', 'python3 ola.py'],
    histIdx: -1,
    replLang: null,
    replDecls: [],
    nano: null,
  };
}

export function TerminalApp() {
  const {
    vfs,
    setVfs,
    cwd: globalCwd,
    setCwd: setGlobalCwd,
    settings,
    installedExtra,
    setInstalledExtra,
    uptimeSec,
    openApp,
    rebootSystem,
    setStage,
    installCustomApp,
    uninstallCustomApp,
    showToast,
  } = useUbuntu();

  const [tabs, setTabs] = useState<TerminalTab[]>(() => [createTab(1, globalCwd)]);
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0].id);
  const [input, setInput] = useState('');
  const [snippets, setSnippets] = useState<string[]>(loadSnippets);
  const [snippetsOpen, setSnippetsOpen] = useState(false);
  const [newSnippet, setNewSnippet] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(SNIPPETS_KEY, JSON.stringify(snippets));
    } catch {}
  }, [snippets]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  const updateTab = (tabId: string, updater: (t: TerminalTab) => TerminalTab) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? updater(t) : t)));
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeTab.entries, activeTabId]);

  const shortCwd = activeTab.cwd === '/home/ubuntu' ? '~' : activeTab.cwd.replace(/^\/home\/ubuntu\//, '~/');
  const promptText =
    activeTab.replLang === 'python'
      ? '>>>'
      : activeTab.replLang === 'node'
        ? '>'
        : `${settings.userName}@${settings.hostname}:${shortCwd}$`;

  const runReplLine = (tab: TerminalTab, rawLine: string) => {
    const trimmed = rawLine.trim();
    if (trimmed === 'exit()' || trimmed === 'quit()' || trimmed === '.exit' || trimmed === 'exit') {
      updateTab(tab.id, (t) => ({
        ...t,
        replLang: null,
        replDecls: [],
        entries: [...t.entries, { id: `r_${Date.now()}`, prompt: promptText, command: trimmed, output: '[REPL encerrado]' }],
      }));
      setInput('');
      return;
    }
    if (!trimmed) {
      updateTab(tab.id, (t) => ({
        ...t,
        entries: [...t.entries, { id: `r_${Date.now()}`, prompt: promptText, command: '', output: '' }],
      }));
      setInput('');
      return;
    }

    if (tab.replLang === 'python') {
      const isAssignOrStmt = /^(def |class |for |while |if |import |from |[A-Za-z_]\w*\s*=[^=]|print\()/.test(trimmed);
      const codeToRun = isAssignOrStmt
        ? [...tab.replDecls, rawLine].join('\n')
        : [...tab.replDecls, `print(${trimmed})`].join('\n');
      setInput('');
      const runAsync = isPyodideReady()
        ? runPythonWasm(codeToRun)
        : Promise.resolve(runPython(codeToRun));
      void runAsync.then((res) => {
        const nextDecls = !res.isError && isAssignOrStmt && !trimmed.startsWith('print(')
          ? [...tab.replDecls, rawLine]
          : tab.replDecls;
        updateTab(tab.id, (t) => ({
          ...t,
          replDecls: nextDecls,
          entries: [
            ...t.entries,
            { id: `r_${Date.now()}_${Math.random()}`, prompt: '>>>', command: rawLine, output: res.output },
          ],
        }));
      });
      return;
    }

    const isDecl = /^(const |let |var |function |class |console\.)/.test(trimmed);
    const codeToRun = isDecl
      ? [...tab.replDecls, rawLine].join('\n')
      : [...tab.replDecls, `console.log(${trimmed})`].join('\n');
    const res = runJavaScript(codeToRun);
    const nextDecls = !res.isError && isDecl && !trimmed.startsWith('console.')
      ? [...tab.replDecls, rawLine]
      : tab.replDecls;
    updateTab(tab.id, (t) => ({
      ...t,
      replDecls: nextDecls,
      entries: [
        ...t.entries,
        { id: `r_${Date.now()}_${Math.random()}`, prompt: '>', command: rawLine, output: res.output },
      ],
    }));
    setInput('');
  };

  const runCommand = (rawLine: string) => {
    if (activeTab.replLang) {
      runReplLine(activeTab, rawLine);
      return;
    }

    const trimmed = rawLine.trim();
    const res = executeShellLine(trimmed, {
      vfs,
      cwd: activeTab.cwd,
      userName: settings.userName,
      hostname: settings.hostname,
      history: activeTab.cmdHistory,
      installedExtra,
      uptimeSec,
    });

    setVfs(res.vfs);
    setGlobalCwd(res.cwd);
    setInstalledExtra(res.installedExtra);

    const shouldClear = res.effects.some((e) => e.type === 'clear');
    const targetTabId = activeTab.id;

    updateTab(targetTabId, (t) => ({
      ...t,
      cwd: res.cwd,
      cmdHistory: trimmed ? [...t.cmdHistory, trimmed] : t.cmdHistory,
      histIdx: -1,
      entries: shouldClear
        ? []
        : [
            ...t.entries,
            {
              id: `${Date.now()}_${Math.random()}`,
              prompt: promptText,
              command: trimmed,
              output: res.output,
            },
          ],
    }));
    setInput('');

    for (const eff of res.effects) {
      if (eff.type === 'openApp') {
        openApp(eff.appId, eff.filePath);
      } else if (eff.type === 'installCustomApp') {
        installCustomApp({
          name: eff.name,
          description: eff.description,
          category: eff.category,
          kind: 'url',
          target: eff.target,
          openMode: eff.openMode,
          color: eff.color,
          emoji: eff.emoji,
        });
      } else if (eff.type === 'uninstallCustomApp') {
        uninstallCustomApp(eff.idOrName);
      } else if (eff.type === 'openNano') {
        const existing = readFile(res.vfs, eff.filePath) ?? '';
        updateTab(targetTabId, (t) => ({
          ...t,
          nano: { filePath: eff.filePath, content: existing },
        }));
      } else if (eff.type === 'startRepl') {
        updateTab(targetTabId, (t) => ({
          ...t,
          replLang: eff.lang,
          replDecls: [],
        }));
      } else if (eff.type === 'reboot') {
        rebootSystem();
      } else if (eff.type === 'lock') {
        setStage('locked');
      } else if (eff.type === 'runRemoteCode') {
        const src = readFile(res.vfs, eff.filePath) ?? '';
        const execMode =
          eff.languageId === 'python' && isPyodideReady()
            ? 'auto'
            : eff.languageId === 'python' || eff.languageId === 'sql'
              ? 'cloud'
              : settings.compilerMode;
        void executeCodeUniversal({
          filePath: eff.filePath,
          source: src,
          mode: execMode,
          customServerUrl: settings.customCompilerUrl,
          languageId: eff.languageId,
          runBash: () => '',
        }).then((codeRes) => {
          updateTab(targetTabId, (t) => ({
            ...t,
            entries: [
              ...t.entries,
              {
                id: `rem_${Date.now()}_${Math.random()}`,
                output: `[${codeRes.language} • exit ${codeRes.exitCode} • ${codeRes.durationMs}ms]\n${codeRes.output}`,
              },
            ],
          }));
        });
      } else if (eff.type === 'gitClone') {
        void cloneGitHubRepo(eff.url, eff.destDir, res.vfs).then((cloneRes) => {
          setVfs(cloneRes.vfs);
          updateTab(targetTabId, (t) => ({
            ...t,
            entries: [...t.entries, { id: `git_${Date.now()}_${Math.random()}`, output: cloneRes.output }],
          }));
        });
      } else if (eff.type === 'httpCurl') {
        void runCurlHttp(eff.url).then((httpOut) => {
          updateTab(targetTabId, (t) => ({
            ...t,
            entries: [...t.entries, { id: `curl_${Date.now()}_${Math.random()}`, output: httpOut }],
          }));
        });
      } else if (eff.type === 'unzipFile') {
        void unzipVfsFile(res.vfs, eff.zipPath, eff.destDir)
          .then((uRes) => {
            setVfs(uRes.vfs);
            updateTab(targetTabId, (t) => ({
              ...t,
              entries: [
                ...t.entries,
                {
                  id: `unzip_${Date.now()}_${Math.random()}`,
                  output: `Extraídos ${uRes.extracted.length} arquivo(s):\n${uRes.extracted.join('\n')}`,
                },
              ],
            }));
          })
          .catch((err) => {
            updateTab(targetTabId, (t) => ({
              ...t,
              entries: [
                ...t.entries,
                { id: `unziperr_${Date.now()}`, output: err instanceof Error ? err.message : String(err) },
              ],
            }));
          });
      }
    }
  };

  const handleTab = () => {
    if (activeTab.replLang) return;
    const suggestions = getAutocompleteSuggestions(input, vfs, activeTab.cwd);
    if (suggestions.length === 1) {
      const tokens = input.split(/\s+/);
      tokens[tokens.length - 1] = suggestions[0];
      setInput(tokens.join(' '));
    } else if (suggestions.length > 1) {
      updateTab(activeTab.id, (t) => ({
        ...t,
        entries: [
          ...t.entries,
          { id: `tab_${Date.now()}`, prompt: promptText, command: input, output: suggestions.join('   ') },
        ],
      }));
    }
  };

  const handleHistoryUp = () => {
    if (activeTab.cmdHistory.length === 0) return;
    const nextIdx = activeTab.histIdx < 0 ? activeTab.cmdHistory.length - 1 : Math.max(0, activeTab.histIdx - 1);
    updateTab(activeTab.id, (t) => ({ ...t, histIdx: nextIdx }));
    setInput(activeTab.cmdHistory[nextIdx]);
  };

  const handleHistoryDown = () => {
    if (activeTab.histIdx < 0) return;
    const nextIdx = activeTab.histIdx + 1;
    if (nextIdx >= activeTab.cmdHistory.length) {
      updateTab(activeTab.id, (t) => ({ ...t, histIdx: -1 }));
      setInput('');
    } else {
      updateTab(activeTab.id, (t) => ({ ...t, histIdx: nextIdx }));
      setInput(activeTab.cmdHistory[nextIdx]);
    }
  };

  const addTab = () => {
    const next = createTab(tabs.length + 1, activeTab.cwd);
    setTabs((prev) => [...prev, next]);
    setActiveTabId(next.id);
    setInput('');
  };

  const closeTab = (id: string) => {
    setTabs((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createTab(1, '/home/ubuntu');
        setActiveTabId(fresh.id);
        return [fresh];
      }
      if (activeTabId === id) {
        setActiveTabId(remaining[remaining.length - 1].id);
      }
      return remaining;
    });
  };

  const saveNano = () => {
    if (!activeTab.nano) return;
    const target = activeTab.nano.filePath;
    const lastSlash = target.lastIndexOf('/');
    const parent = lastSlash > 0 ? target.slice(0, lastSlash) : '/';
    setVfs((prev) => writeFile(parent !== '/' ? mkdir(prev, parent, true) : prev, target, activeTab.nano!.content, false));
    showToast(`nano: salvo em ${target}`);
    updateTab(activeTab.id, (t) =>
      t.nano ? { ...t, nano: { ...t.nano, status: `Gravado ${t.nano.content.split('\n').length} linhas em ${target}` } } : t,
    );
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#300A24', color: '#F8F8F2', minHeight: 0 }}>
      {/* Barra de Abas do Terminal */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '4px 8px 0',
          background: '#1E0616',
          borderBottom: '1px solid rgba(255,255,255,0.12)',
          overflowX: 'auto',
          flexShrink: 0,
        }}
      >
        {tabs.map((t) => {
          const active = t.id === activeTab.id;
          return (
            <div
              key={t.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 8px',
                borderRadius: '8px 8px 0 0',
                background: active ? '#300A24' : 'transparent',
                borderTop: active ? '2px solid #E95420' : '2px solid transparent',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => setActiveTabId(t.id)}
                className="mono"
                style={{ background: 'transparent', border: 'none', color: active ? '#fff' : '#CBD5E1', fontSize: 11.5 }}
              >
                {t.nano ? `nano: ${t.nano.filePath.split('/').pop()}` : t.replLang ? `${t.replLang} REPL` : t.title}
              </button>
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={() => closeTab(t.id)}
                  style={{ background: 'transparent', border: 'none', color: '#9CA3AF', padding: 1 }}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={addTab}
          style={{ background: 'transparent', border: 'none', color: '#E5E7EB', padding: 5, flexShrink: 0 }}
          title="Nova aba do Terminal"
        >
          <Plus size={14} />
        </button>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 4, flexShrink: 0, paddingBottom: 4 }}>
          <button
            type="button"
            onClick={() => setSnippetsOpen((v) => !v)}
            style={{
              background: snippetsOpen ? 'rgba(233,84,32,0.28)' : 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: 6,
              color: '#FBBF24',
              padding: '3px 7px',
              fontSize: 11,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
            title="Comandos favoritos"
          >
            <Star size={12} /> Snippets
          </button>
          <button
            type="button"
            onClick={() => {
              const logText = activeTab.entries
                .map((en) => [en.prompt ? `${en.prompt} ${en.command || ''}` : '', en.output].filter(Boolean).join('\n'))
                .join('\n\n');
              const dest = `/home/ubuntu/Documentos/terminal_${Date.now().toString(36)}.txt`;
              setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Documentos', true), dest, logText, false));
              showToast(`Log exportado: ${dest}`);
            }}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: 6,
              color: '#93C5FD',
              padding: '3px 7px',
              fontSize: 11,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
            title="Exportar log da sessão para Documentos"
          >
            <Download size={12} /> Log
          </button>
        </div>
      </div>

      {snippetsOpen && (
        <div
          style={{
            padding: '7px 10px',
            background: '#220619',
            borderBottom: '1px solid rgba(255,255,255,0.14)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {snippets.map((snip) => (
              <div
                key={snip}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'rgba(255,255,255,0.09)',
                  borderRadius: 7,
                  padding: '2px 6px',
                }}
              >
                <button
                  type="button"
                  className="mono"
                  style={{ background: 'transparent', border: 'none', color: '#E5E7EB', fontSize: 11.5 }}
                  onClick={() => {
                    runCommand(snip);
                    setSnippetsOpen(false);
                  }}
                >
                  {snip}
                </button>
                <button
                  type="button"
                  style={{ background: 'transparent', border: 'none', color: '#F87171', padding: 1 }}
                  onClick={() => setSnippets((prev) => prev.filter((s) => s !== snip))}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = newSnippet.trim();
              if (!clean) return;
              setSnippets((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
              setNewSnippet('');
            }}
            style={{ display: 'flex', gap: 5 }}
          >
            <input
              className="mono"
              value={newSnippet}
              onChange={(e) => setNewSnippet(e.target.value)}
              placeholder="Novo snippet favorito (ex: ls -lh /home/ubuntu)..."
              style={{
                flex: 1,
                background: '#300A24',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: 6,
                padding: '4px 8px',
                fontSize: 16,
              }}
            />
            <button type="submit" className="yaru-btn primary" style={{ padding: '4px 9px', fontSize: 11.5 }}>
              Salvar
            </button>
          </form>
        </div>
      )}

      {/* GNU nano inline mode */}
      {activeTab.nano ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, background: '#111827' }}>
          <div
            className="mono"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '6px 10px',
              background: '#E5E7EB',
              color: '#111827',
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            <span>GNU nano 8.0</span>
            <span>{activeTab.nano.filePath}</span>
          </div>

          <textarea
            className="mono"
            value={activeTab.nano.content}
            onChange={(e) => {
              const val = e.target.value;
              updateTab(activeTab.id, (t) => (t.nano ? { ...t, nano: { ...t.nano, content: val, status: undefined } } : t));
            }}
            style={{
              flex: 1,
              background: '#111827',
              color: '#F8FAFC',
              border: 'none',
              outline: 'none',
              padding: 10,
              fontSize: 16,
              lineHeight: 1.45,
              resize: 'none',
            }}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />

          {activeTab.nano.status && (
            <div className="mono" style={{ textAlign: 'center', background: '#1E293B', color: '#86EFAC', padding: '4px 8px', fontSize: 11.5 }}>
              [ {activeTab.nano.status} ]
            </div>
          )}

          <div
            className="mono"
            style={{
              display: 'flex',
              gap: 8,
              padding: '7px 10px',
              background: '#1F2937',
              borderTop: '1px solid #374151',
              fontSize: 12,
            }}
          >
            <button type="button" className="yaru-btn primary" style={{ flex: 1 }} onClick={saveNano}>
              <Save size={13} /> ^O Salvar
            </button>
            <button
              type="button"
              className="yaru-btn"
              style={{ flex: 1 }}
              onClick={() => updateTab(activeTab.id, (t) => ({ ...t, nano: null }))}
            >
              <X size={13} /> ^X Sair
            </button>
          </div>
        </div>
      ) : (
        <div
          style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}
          onClick={() => inputRef.current?.focus()}
        >
          <div
            ref={scrollRef}
            className="mono"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: 12,
              fontSize: settings.codeFontSize ?? 13,
              lineHeight: 1.45,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {activeTab.entries.map((entry) => (
              <div key={entry.id} style={{ marginBottom: 8 }}>
                {entry.prompt && (
                  <div>
                    <span style={{ color: '#8AE234', fontWeight: 700 }}>{entry.prompt}</span>{' '}
                    <span>{entry.command}</span>
                  </div>
                )}
                {entry.output && (
                  <div style={{ color: entry.isBanner ? '#FDE68A' : '#F3F4F6', marginTop: 2 }}>
                    {entry.isBanner
                      ? entry.output
                      : entry.output.split('\n').map((line, lIdx) => (
                          <div key={lIdx}>
                            {colorizeTerminalLine(line).map((tok, tIdx) => (
                              <span
                                key={tIdx}
                                style={{
                                  color: tok.color,
                                  fontWeight: tok.bold ? 700 : undefined,
                                }}
                              >
                                {tok.text}
                              </span>
                            ))}
                          </div>
                        ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              gap: 6,
              overflowX: 'auto',
              padding: '6px 8px',
              background: '#220619',
              borderTop: '1px solid rgba(255,255,255,0.12)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {TOUCH_SHORTCUTS.map((sc) => (
              <button
                key={sc.label}
                type="button"
                className="mono"
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  fontSize: 12,
                  flexShrink: 0,
                }}
                onClick={() => {
                  if (sc.action === 'tab') handleTab();
                  else if (sc.action === 'ctrlc') {
                    updateTab(activeTab.id, (t) => ({
                      ...t,
                      replLang: null,
                      replDecls: [],
                      entries: [...t.entries, { id: `cc_${Date.now()}`, prompt: promptText, command: `${input}^C`, output: '' }],
                    }));
                    setInput('');
                  } else if (sc.action === 'ctrll') {
                    updateTab(activeTab.id, (t) => ({ ...t, entries: [] }));
                  } else if (sc.action === 'up') handleHistoryUp();
                  else if (sc.action === 'down') handleHistoryDown();
                  else if (sc.insert === 'neofetch' || sc.insert === 'ls -la' || sc.insert === 'clear') {
                    runCommand(sc.insert);
                  } else if (sc.insert) {
                    setInput((v) => v + sc.insert);
                  }
                  inputRef.current?.focus();
                }}
              >
                {sc.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCommand(input);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 10px',
              background: '#200517',
              borderTop: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            <span className="mono" style={{ color: '#8AE234', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>
              {activeTab.replLang ? promptText : `${shortCwd}$`}
            </span>
            <input
              ref={inputRef}
              className="mono"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault();
                  handleTab();
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  handleHistoryUp();
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  handleHistoryDown();
                }
              }}
              placeholder={activeTab.replLang ? `Código ${activeTab.replLang} (exit para sair)...` : 'Digite um comando Linux...'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: '#fff', fontSize: 16 }}
            />
            <button
              type="submit"
              style={{
                background: '#E95420',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '6px 11px',
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              Run
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
