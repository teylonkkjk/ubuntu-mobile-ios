import { Check } from 'lucide-react';
import { useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { readFile, writeFile } from '../os/vfs';

const NOTES_PATH = '/home/ubuntu/Documentos/notas.md';

export function NotesApp() {
  const { vfs, setVfs } = useUbuntu();
  const [text, setText] = useState(() => readFile(vfs, NOTES_PATH) ?? '');
  const [saved, setSaved] = useState(false);

  const handleChange = (val: string) => {
    setText(val);
    try {
      setVfs((prev) => writeFile(prev, NOTES_PATH, val, false));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 900);
    } catch {}
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 12px',
          background: 'var(--yaru-surface)',
          borderBottom: '1px solid var(--yaru-border)',
          fontSize: 12,
        }}
      >
        <span className="mono" style={{ color: 'var(--yaru-text-dim)' }}>
          {NOTES_PATH}
        </span>
        {saved && (
          <span style={{ color: '#22C55E', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Check size={13} /> Salvo
          </span>
        )}
      </div>
      <textarea
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Suas anotações salvas direto no Linux VFS..."
        style={{
          flex: 1,
          border: 'none',
          outline: 'none',
          resize: 'none',
          padding: 14,
          background: 'var(--yaru-bg)',
          color: 'var(--yaru-text)',
          lineHeight: 1.55,
        }}
      />
    </div>
  );
}
