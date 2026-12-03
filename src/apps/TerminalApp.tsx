import { useEffect, useRef, useState } from 'react';
import { executeCodeUniversal } from '../os/codeRunner';
import { cloneGitHubRepo, runCurlHttp } from '../os/gitEngine';
import { executeShellLine, getAutocompleteSuggestions } from '../os/shellEngine';
import { unzipVfsFile } from '../os/zipEngine';
import { ISO_DATA, readFile } from '../os/vfs';
import { useUbuntu } from '../os/useUbuntuStore';

interface TermEntry {
  id: string;
  prompt?: string;
  command?: string;
  output: string;
  isBanner?: boolean;
}

const TOUCH_SHORTCUTS = [
  { label: 'Tab', action: 'tab' },
  { label: '↑', action: 'up' },
  { label: '↓', action: 'down' },
  { label: 'neofetch', insert: 'neofetch' },
  { label: 'ls -la', insert: 'ls -la' },
  { label: '|', insert: ' | ' },
  { label: '>', insert: ' > ' },
  { label: '~/', insert: '~/' },
  { label: 'clear', insert: 'clear' },
];

export function TerminalApp() {
  const {
    vfs,
    setVfs,
    cwd,
    setCwd,
    settings,
    installedExtra,
    setInstalledExtra,
    uptimeSec,
    openApp,
    rebootSystem,
    installCustomApp,
    uninstallCustomApp,
  } = useUbuntu();

  const [entries, setEntries] = useState<TermEntry[]>([
    {
      id: 'welcome',
      isBanner: true,
      output: `${ISO_DATA.releaseInfo}\nBash ${ISO_DATA.bashVersion} | ${ISO_DATA.totalPackages} pacotes da ISO | Digite 'help' ou 'neofetch'.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([
    'neofetch',
    'ls -la',
    'cat /etc/os-release',
    'dpkg -l gnome',
    'python3 ola.py',
  ]);
  const [histIdx, setHistIdx] = useState(-1);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries]);

  const shortCwd = cwd === '/home/ubuntu' ? '~' : cwd.replace(/^\/home\/ubuntu\//, '~/');
  const promptText = `${settings.userName}@${settings.hostname}:${shortCwd}$`;

  const runCommand = (rawLine: string) => {
    const trimmed = rawLine.trim();
    const res = executeShellLine(trimmed, {
      vfs,
      cwd,
      userName: settings.userName,
      hostname: settings.hostname,
      history: cmdHistory,
      installedExtra,
      uptimeSec,
    });

    setVfs(res.vfs);
    setCwd(res.cwd);
    setInstalledExtra(res.installedExtra);

    const shouldClear = res.effects.some((e) => e.type === 'clear');
    if (shouldClear) {
      setEntries([]);
    } else {
      setEntries((prev) => [
        ...prev,
        {
          id: `${Date.now()}_${Math.random()}`,
          prompt: promptText,
          command: trimmed,
          output: res.output,
        },
      ]);
    }

    if (trimmed) {
      setCmdHistory((prev) => [...prev, trimmed]);
    }
    setHistIdx(-1);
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
      } else if (eff.type === 'reboot') {
        rebootSystem();
      } else if (eff.type === 'runRemoteCode') {
        const src = readFile(res.vfs, eff.filePath) ?? '';
        void executeCodeUniversal({
          filePath: eff.filePath,
          source: src,
          mode: eff.languageId === 'python' || eff.languageId === 'sql' ? 'cloud' : settings.compilerMode,
          customServerUrl: settings.customCompilerUrl,
          languageId: eff.languageId,
          runBash: () => '',
        }).then((codeRes) => {
          setEntries((prev) => [
            ...prev,
            {
              id: `rem_${Date.now()}_${Math.random()}`,
              output: `[${codeRes.language} • exit ${codeRes.exitCode} • ${codeRes.durationMs}ms]\n${codeRes.output}`,
            },
          ]);
        });
      } else if (eff.type === 'gitClone') {
        void cloneGitHubRepo(eff.url, eff.destDir, res.vfs).then((cloneRes) => {
          setVfs(cloneRes.vfs);
          setEntries((prev) => [
            ...prev,
            {
              id: `git_${Date.now()}_${Math.random()}`,
              output: cloneRes.output,
            },
          ]);
        });
      } else if (eff.type === 'httpCurl') {
        void runCurlHttp(eff.url).then((httpOut) => {
          setEntries((prev) => [
            ...prev,
            {
              id: `curl_${Date.now()}_${Math.random()}`,
              output: httpOut,
            },
          ]);
        });
      } else if (eff.type === 'unzipFile') {
        void unzipVfsFile(res.vfs, eff.zipPath, eff.destDir)
          .then((uRes) => {
            setVfs(uRes.vfs);
            setEntries((prev) => [
              ...prev,
              {
                id: `unzip_${Date.now()}_${Math.random()}`,
                output: `Extraídos ${uRes.extracted.length} arquivo(s):\n${uRes.extracted.join('\n')}`,
              },
            ]);
          })
          .catch((err) => {
            setEntries((prev) => [
              ...prev,
              {
                id: `unziperr_${Date.now()}`,
                output: err instanceof Error ? err.message : String(err),
              },
            ]);
          });
      }
    }
  };

  const handleTab = () => {
    const suggestions = getAutocompleteSuggestions(input, vfs, cwd);
    if (suggestions.length === 1) {
      const tokens = input.split(/\s+/);
      tokens[tokens.length - 1] = suggestions[0];
      setInput(tokens.join(' '));
    } else if (suggestions.length > 1) {
      setEntries((prev) => [
        ...prev,
        {
          id: `tab_${Date.now()}`,
          prompt: promptText,
          command: input,
          output: suggestions.join('   '),
        },
      ]);
    }
  };

  const handleHistoryUp = () => {
    if (cmdHistory.length === 0) return;
    const nextIdx = histIdx < 0 ? cmdHistory.length - 1 : Math.max(0, histIdx - 1);
    setHistIdx(nextIdx);
    setInput(cmdHistory[nextIdx]);
  };

  const handleHistoryDown = () => {
    if (histIdx < 0) return;
    const nextIdx = histIdx + 1;
    if (nextIdx >= cmdHistory.length) {
      setHistIdx(-1);
      setInput('');
    } else {
      setHistIdx(nextIdx);
      setInput(cmdHistory[nextIdx]);
    }
  };

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        background: '#300A24',
        color: '#F8F8F2',
        minHeight: 0,
      }}
      onClick={() => inputRef.current?.focus()}
    >
      <div
        ref={scrollRef}
        className="mono"
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 12,
          fontSize: 12.5,
          lineHeight: 1.45,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {entries.map((entry) => (
          <div key={entry.id} style={{ marginBottom: 8 }}>
            {entry.prompt && (
              <div>
                <span style={{ color: '#8AE234', fontWeight: 700 }}>
                  {entry.prompt.split(':')[0]}
                </span>
                <span style={{ color: '#fff' }}>:</span>
                <span style={{ color: '#729FCF', fontWeight: 700 }}>
                  {shortCwd}$
                </span>{' '}
                <span>{entry.command}</span>
              </div>
            )}
            {entry.output && (
              <div style={{ color: entry.isBanner ? '#FDE68A' : '#F3F4F6', marginTop: 2 }}>
                {entry.output}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Barra Touch Linux para iPhone */}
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
              else if (sc.action === 'up') handleHistoryUp();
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
          {shortCwd}$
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
          placeholder="Digite um comando Linux..."
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: '#fff',
            fontSize: 16,
          }}
        />
        <button
          type="submit"
          style={{
            padding: '6px 12px',
            borderRadius: 8,
            border: 'none',
            background: 'var(--yaru-accent)',
            color: '#fff',
            fontWeight: 700,
            fontSize: 12.5,
          }}
        >
          Run
        </button>
      </form>
    </div>
  );
}
