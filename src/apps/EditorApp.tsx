import { Play, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { executeShellLine } from '../os/shellEngine';
import { useUbuntu } from '../os/useUbuntuStore';
import { readFile, writeFile } from '../os/vfs';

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

  const [filePath, setFilePath] = useState(initialPath || '/home/ubuntu/ola.py');
  const [content, setContent] = useState('');
  const [runOutput, setRunOutput] = useState<string | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    const target = initialPath || '/home/ubuntu/ola.py';
    setFilePath(target);
    setContent(readFile(vfs, target) ?? '');
    setRunOutput(null);
  }, [initialPath, vfs]);

  const handleSave = () => {
    try {
      setVfs((prev) => writeFile(prev, filePath, content, false));
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 1500);
    } catch (err) {
      setRunOutput(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRun = () => {
    const updatedVfs = writeFile(vfs, filePath, content, false);
    setVfs(updatedVfs);
    const cmd = filePath.endsWith('.py')
      ? `python3 ${filePath}`
      : filePath.endsWith('.js')
        ? `node ${filePath}`
        : `bash ${filePath}`;
    const res = executeShellLine(cmd, {
      vfs: updatedVfs,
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
    setRunOutput(res.output || '(concluído sem saída)');
  };

  const isRunnable = /\.(py|js|sh)$/i.test(filePath);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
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
          style={{ flex: 1, padding: '5px 8px', fontSize: 13 }}
        />
        <button type="button" className="yaru-btn" onClick={handleSave}>
          <Save size={14} />
          {savedFlag ? 'Salvo!' : 'Salvar'}
        </button>
        {isRunnable && (
          <button type="button" className="yaru-btn primary" onClick={handleRun}>
            <Play size={14} /> Executar
          </button>
        )}
      </div>

      <textarea
        className="mono"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        spellCheck={false}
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
        }}
      />

      {runOutput !== null && (
        <div
          className="mono"
          style={{
            maxHeight: 150,
            overflowY: 'auto',
            padding: 10,
            background: '#300A24',
            color: '#86EFAC',
            borderTop: '1px solid var(--yaru-border)',
            fontSize: 12,
            whiteSpace: 'pre-wrap',
          }}
        >
          {runOutput}
        </div>
      )}
    </div>
  );
}
