import {
  Check,
  Eye,
  FilePlus2,
  Pin,
  PinOff,
  Search,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { speakText, stopSpeaking } from '../os/nativeSystem';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, readFile, removeNode, writeFile } from '../os/vfs';

const LEGACY_NOTES_PATH = '/home/ubuntu/Documentos/notas.md';
const NOTES_DIR = '/home/ubuntu/Documentos/Notas';
const PINS_KEY = 'ubuntu_notes_pins_v1';

function extractTags(content: string): string[] {
  const m = content.match(/#[a-zA-Z0-9_\u00C0-\u017F-]+/g);
  return m ? Array.from(new Set(m)) : [];
}

export function NotesApp() {
  const { vfs, setVfs, showToast } = useUbuntu();
  const [selectedPath, setSelectedPath] = useState<string>(() => {
    const existing = findNodes(vfs, NOTES_DIR).filter((p) => p.endsWith('.md'));
    return existing[0] || `${NOTES_DIR}/bem_vindo.md`;
  });
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pins, setPins] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(PINS_KEY);
      if (raw) return JSON.parse(raw) as string[];
    } catch {}
    return [];
  });

  useEffect(() => {
    const existing = findNodes(vfs, NOTES_DIR).filter((p) => p.endsWith('.md'));
    if (existing.length === 0) {
      const legacy = readFile(vfs, LEGACY_NOTES_PATH) ?? '# Notas Ubuntu\n\n- [ ] Testar leitor Markdown\n- [ ] Adicionar tags #ideia #linux\n';
      const initialPath = `${NOTES_DIR}/bem_vindo.md`;
      setVfs((prev) => writeFile(mkdir(prev, NOTES_DIR, true), initialPath, legacy, false));
      setSelectedPath(initialPath);
    }
  }, [vfs, setVfs]);

  useEffect(() => {
    try {
      localStorage.setItem(PINS_KEY, JSON.stringify(pins));
    } catch {}
  }, [pins]);

  useEffect(() => {
    return () => {
      void stopSpeaking();
    };
  }, []);

  const allNotes = useMemo(() => {
    const paths = findNodes(vfs, NOTES_DIR).filter((p) => p.endsWith('.md'));
    const rows = paths.map((p) => {
      const body = readFile(vfs, p) ?? '';
      return {
        path: p,
        name: (p.split('/').pop() || p).replace(/\.md$/i, ''),
        content: body,
        tags: extractTags(body),
        pinned: pins.includes(p),
      };
    });
    return rows.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name));
  }, [vfs, pins]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    allNotes.forEach((n) => n.tags.forEach((t) => set.add(t)));
    return Array.from(set);
  }, [allNotes]);

  const visibleNotes = allNotes.filter((n) => {
    const q = query.trim().toLowerCase();
    const matchQ = !q || n.name.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    const matchTag = !tagFilter || n.tags.includes(tagFilter);
    return matchQ && matchTag;
  });

  const activeNote = allNotes.find((n) => n.path === selectedPath) || allNotes[0] || null;
  const text = activeNote?.content ?? '';

  const updateNoteText = (val: string) => {
    if (!activeNote) return;
    setVfs((prev) => writeFile(mkdir(prev, NOTES_DIR, true), activeNote.path, val, false));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 900);
  };

  const createNote = () => {
    const rawName = window.prompt('Nome da nova nota:', `nota_${Date.now().toString(36).slice(-4)}`);
    if (!rawName || !rawName.trim()) return;
    const clean = rawName.trim().replace(/[^a-zA-Z0-9_\-\u00C0-\u017F ]/g, '').replace(/\s+/g, '_');
    const dest = `${NOTES_DIR}/${clean}.md`;
    setVfs((prev) => writeFile(mkdir(prev, NOTES_DIR, true), dest, `# ${rawName.trim()}\n\n#nota\n\n- [ ] Primeiro item\n`, false));
    setSelectedPath(dest);
    setPreviewMode(false);
  };

  const toggleChecklistLine = (lineIdx: number) => {
    const lines = text.split('\n');
    const line = lines[lineIdx];
    if (!line) return;
    if (/^\s*-\s*\[\s\]/.test(line)) {
      lines[lineIdx] = line.replace(/-\s*\[\s\]/, '- [x]');
    } else if (/^\s*-\s*\[[xX]\]/.test(line)) {
      lines[lineIdx] = line.replace(/-\s*\[[xX]\]/, '- [ ]');
    }
    updateNoteText(lines.join('\n'));
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* Barra superior Obsidian */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          alignItems: 'center',
          padding: '7px 10px',
          background: 'var(--yaru-surface)',
          borderBottom: '1px solid var(--yaru-border)',
          flexShrink: 0,
        }}
      >
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={13} color="var(--yaru-text-dim)" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            className="yaru-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar notas ou #tags..."
            style={{ padding: '4px 8px 4px 28px', fontSize: 16 }}
          />
        </div>
        <button type="button" className="yaru-btn primary" style={{ padding: '5px 8px', fontSize: 11.5 }} onClick={createNote}>
          <FilePlus2 size={13} /> Nova
        </button>
      </div>

      {/* Lista horizontal de notas + tags */}
      <div
        style={{
          display: 'flex',
          gap: 5,
          overflowX: 'auto',
          padding: '6px 10px',
          background: 'var(--yaru-surface-elevated)',
          borderBottom: '1px solid var(--yaru-border)',
          flexShrink: 0,
        }}
      >
        {visibleNotes.map((n) => (
          <button
            key={n.path}
            type="button"
            className={`yaru-btn ${activeNote?.path === n.path ? 'primary' : ''}`}
            style={{ padding: '4px 9px', fontSize: 11.5, flexShrink: 0 }}
            onClick={() => setSelectedPath(n.path)}
          >
            {n.pinned ? '📌 ' : ''}
            {n.name}
          </button>
        ))}
      </div>

      {allTags.length > 0 && (
        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', padding: '5px 10px', borderBottom: '1px solid var(--yaru-border)', flexShrink: 0 }}>
          <button
            type="button"
            className={`yaru-btn ${tagFilter === null ? 'primary' : ''}`}
            style={{ padding: '2px 7px', fontSize: 11, flexShrink: 0 }}
            onClick={() => setTagFilter(null)}
          >
            Todas
          </button>
          {allTags.map((tg) => (
            <button
              key={tg}
              type="button"
              className={`yaru-btn ${tagFilter === tg ? 'primary' : ''}`}
              style={{ padding: '2px 7px', fontSize: 11, flexShrink: 0 }}
              onClick={() => setTagFilter(tagFilter === tg ? null : tg)}
            >
              {tg}
            </button>
          ))}
        </div>
      )}

      {activeNote && (
        <>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '6px 10px',
              background: 'var(--yaru-surface)',
              borderBottom: '1px solid var(--yaru-border)',
              gap: 6,
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', gap: 5, alignItems: 'center', overflowX: 'auto' }}>
              <button
                type="button"
                className={`yaru-btn ${previewMode ? 'primary' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11.5 }}
                onClick={() => setPreviewMode((v) => !v)}
              >
                <Eye size={12} /> {previewMode ? 'Editar' : 'Preview'}
              </button>
              <button
                type="button"
                className={`yaru-btn ${activeNote.pinned ? 'primary' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11.5 }}
                onClick={() =>
                  setPins((prev) =>
                    prev.includes(activeNote.path)
                      ? prev.filter((p) => p !== activeNote.path)
                      : [...prev, activeNote.path],
                  )
                }
              >
                {activeNote.pinned ? <PinOff size={12} /> : <Pin size={12} />}
              </button>
              <button
                type="button"
                className={`yaru-btn ${speaking ? 'primary' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11.5 }}
                onClick={() => {
                  if (speaking) {
                    void stopSpeaking();
                    setSpeaking(false);
                  } else {
                    setSpeaking(true);
                    void speakText(text.replace(/[#`*[\]]/g, ''));
                  }
                }}
                title="Ouvir nota em voz alta (TTS)"
              >
                {speaking ? <VolumeX size={12} /> : <Volume2 size={12} />}
              </button>
              {allNotes.length > 1 && (
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '4px 8px' }}
                  onClick={() => {
                    setVfs((prev) => removeNode(prev, activeNote.path, true));
                    showToast('Nota removida.');
                  }}
                >
                  <Trash2 size={12} color="#EF4444" />
                </button>
              )}
            </div>
            {saved && (
              <span style={{ color: '#22C55E', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <Check size={12} /> Salvo
              </span>
            )}
          </div>

          {previewMode ? (
            <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 6, lineHeight: 1.55 }}>
              {text.split('\n').map((line, idx) => {
                if (/^\s*-\s*\[(\s|x|X)\]/.test(line)) {
                  const checked = /^\s*-\s*\[[xX]\]/.test(line);
                  const label = line.replace(/^\s*-\s*\[(\s|x|X)\]\s*/, '');
                  return (
                    <label
                      key={idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        cursor: 'pointer',
                        textDecoration: checked ? 'line-through' : 'none',
                        opacity: checked ? 0.65 : 1,
                      }}
                    >
                      <input type="checkbox" checked={checked} onChange={() => toggleChecklistLine(idx)} />
                      <span>{label}</span>
                    </label>
                  );
                }
                if (line.startsWith('# ')) return <h2 key={idx} style={{ margin: '6px 0 2px', color: 'var(--yaru-accent)' }}>{line.slice(2)}</h2>;
                if (line.startsWith('## ')) return <h3 key={idx} style={{ margin: '6px 0 2px' }}>{line.slice(3)}</h3>;
                return <div key={idx} style={{ fontSize: 14, minHeight: line ? undefined : 10 }}>{line}</div>;
              })}
            </div>
          ) : (
            <textarea
              value={text}
              onChange={(e) => updateNoteText(e.target.value)}
              placeholder="Escreva em Markdown (# título, #tag, - [ ] tarefa)..."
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
          )}
        </>
      )}
    </div>
  );
}
