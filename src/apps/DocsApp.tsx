import { Download, Edit3, Eye, FilePlus2, FileSpreadsheet, FileText, Plus, Save } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, normalizePath, readFile, writeFile } from '../os/vfs';
import { exportFileToIphone } from './FilesApp';

// ---------------------------------------------------------------------------
// Calc Formula Evaluator (Exported for unit testing)
// ---------------------------------------------------------------------------

function cellRefToCoords(ref: string): { row: number; col: number } | null {
  const m = ref.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  let col = 0;
  for (let i = 0; i < m[1].length; i++) {
    col = col * 26 + (m[1].charCodeAt(i) - 64);
  }
  return { col: col - 1, row: Number.parseInt(m[2], 10) - 1 };
}

function numericValue(raw: string | undefined, grid: string[][], depth: number): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (trimmed.startsWith('=')) {
    const res = evaluateSheetFormula(trimmed, grid, depth + 1);
    const n = Number(res);
    return Number.isNaN(n) ? 0 : n;
  }
  const n = Number(trimmed.replace(',', '.'));
  return Number.isNaN(n) ? 0 : n;
}

function collectRangeNumbers(rangeExpr: string, grid: string[][], depth: number): number[] {
  const nums: number[] = [];
  for (const part of rangeExpr.split(',')) {
    const clean = part.trim();
    if (clean.includes(':')) {
      const [aStr, bStr] = clean.split(':');
      const a = cellRefToCoords(aStr);
      const b = cellRefToCoords(bStr);
      if (!a || !b) continue;
      const rMin = Math.min(a.row, b.row);
      const rMax = Math.max(a.row, b.row);
      const cMin = Math.min(a.col, b.col);
      const cMax = Math.max(a.col, b.col);
      for (let r = rMin; r <= rMax; r++) {
        for (let c = cMin; c <= cMax; c++) {
          const raw = grid[r]?.[c];
          if (raw !== undefined && raw.trim() !== '') {
            nums.push(numericValue(raw, grid, depth));
          }
        }
      }
    } else {
      const coords = cellRefToCoords(clean);
      if (coords) {
        nums.push(numericValue(grid[coords.row]?.[coords.col], grid, depth));
      } else {
        const n = Number(clean);
        if (!Number.isNaN(n)) nums.push(n);
      }
    }
  }
  return nums;
}

export function evaluateSheetFormula(raw: string, grid: string[][], depth = 0): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('=')) return raw;
  if (depth > 8) return '#REF!';

  try {
    let expr = trimmed.slice(1).trim();

    expr = expr.replace(
      /\b(SUM|AVG|AVERAGE|MIN|MAX|COUNT)\s*\(([^)]+)\)/gi,
      (_, fn: string, arg: string) => {
        const nums = collectRangeNumbers(arg, grid, depth);
        const upper = fn.toUpperCase();
        if (upper === 'SUM') return String(nums.reduce((a, b) => a + b, 0));
        if (upper === 'AVG' || upper === 'AVERAGE') {
          return nums.length ? String(nums.reduce((a, b) => a + b, 0) / nums.length) : '0';
        }
        if (upper === 'MIN') return nums.length ? String(Math.min(...nums)) : '0';
        if (upper === 'MAX') return nums.length ? String(Math.max(...nums)) : '0';
        return String(nums.length);
      },
    );

    expr = expr.replace(/\b([A-Z]{1,2}\d+)\b/gi, (tok) => {
      const coords = cellRefToCoords(tok);
      if (!coords) return '0';
      return String(numericValue(grid[coords.row]?.[coords.col], grid, depth));
    });

    if (!/^[0-9+\-*/().\s]+$/.test(expr)) return '#ERR!';
    const result = Function(`"use strict"; return (${expr});`)();
    if (typeof result !== 'number' || !Number.isFinite(result)) return '#DIV/0!';
    return Number.isInteger(result) ? String(result) : String(Number(result.toFixed(2)));
  } catch {
    return '#ERR!';
  }
}

function parseCsv(text: string): string[][] {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','));
  const colCount = Math.max(4, ...rows.map((r) => r.length));
  const rowCount = Math.max(6, rows.length);
  return Array.from({ length: rowCount }, (_, r) =>
    Array.from({ length: colCount }, (__, c) => rows[r]?.[c] ?? ''),
  );
}

function serializeCsv(grid: string[][]): string {
  return grid.map((row) => row.join(',')).join('\n') + '\n';
}

function colLetter(idx: number): string {
  return String.fromCharCode(65 + idx);
}

function renderInlineMd(line: string): React.ReactNode {
  const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('`') && tok.endsWith('`')) {
      return (
        <code key={i} className="mono" style={{ background: 'rgba(255,255,255,0.1)', padding: '1px 4px', borderRadius: 4 }}>
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*')) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    return tok;
  });
}

function MarkdownPreview({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5, lineHeight: 1.55 }}>
      {lines.map((line, i) => {
        const t = line.trim();
        if (!t) return <div key={i} style={{ height: 6 }} />;
        if (t.startsWith('# ')) return <h1 key={i} style={{ fontSize: 20, margin: '4px 0' }}>{renderInlineMd(t.slice(2))}</h1>;
        if (t.startsWith('## ')) return <h2 key={i} style={{ fontSize: 16.5, margin: '4px 0', color: '#F97316' }}>{renderInlineMd(t.slice(3))}</h2>;
        if (t.startsWith('### ')) return <h3 key={i} style={{ fontSize: 14.5, margin: '3px 0' }}>{renderInlineMd(t.slice(4))}</h3>;
        if (t === '---') return <hr key={i} style={{ borderColor: 'var(--yaru-border)', width: '100%' }} />;
        if (t.startsWith('- ') || t.startsWith('* ')) {
          return (
            <div key={i} style={{ paddingLeft: 14 }}>
              • {renderInlineMd(t.slice(2))}
            </div>
          );
        }
        return <p key={i} style={{ margin: 0 }}>{renderInlineMd(line)}</p>;
      })}
    </div>
  );
}

export function DocsApp({ initialPath }: { initialPath?: string }) {
  const { vfs, setVfs } = useUbuntu();
  const initialIsCsv = Boolean(initialPath && initialPath.toLowerCase().endsWith('.csv'));

  const [mode, setMode] = useState<'writer' | 'calc'>(initialIsCsv ? 'calc' : 'writer');

  // Writer state
  const [docPath, setDocPath] = useState(
    initialPath && !initialIsCsv ? initialPath : '/home/ubuntu/Documentos/notas.md',
  );
  const [docContent, setDocContent] = useState(() => readFile(vfs, docPath) ?? '');
  const [docPreview, setDocPreview] = useState(false);

  // Calc state
  const [sheetPath, setSheetPath] = useState(
    initialPath && initialIsCsv ? initialPath : '/home/ubuntu/Documentos/orcamento.csv',
  );
  const [grid, setGrid] = useState<string[][]>(() =>
    parseCsv(readFile(vfs, sheetPath) ?? 'Item,Valor,Qtd,Total\n'),
  );
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [savedFlag, setSavedFlag] = useState(false);

  const writerRef = useRef<HTMLTextAreaElement | null>(null);
  const lastInitialRef = useRef<string | undefined>(initialPath);

  useEffect(() => {
    if (!initialPath || initialPath === lastInitialRef.current) return;
    lastInitialRef.current = initialPath;
    if (initialPath.toLowerCase().endsWith('.csv')) {
      setMode('calc');
      setSheetPath(initialPath);
      setGrid(parseCsv(readFile(vfs, initialPath) ?? ''));
    } else {
      setMode('writer');
      setDocPath(initialPath);
      setDocContent(readFile(vfs, initialPath) ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPath]);

  const docFiles = useMemo(
    () =>
      findNodes(vfs, '/home/ubuntu').filter(
        (p) => /\.(md|txt)$/i.test(p) && readFile(vfs, p) !== null,
      ),
    [vfs],
  );
  const csvFiles = useMemo(
    () =>
      findNodes(vfs, '/home/ubuntu').filter(
        (p) => /\.csv$/i.test(p) && readFile(vfs, p) !== null,
      ),
    [vfs],
  );

  const flashSaved = () => {
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1200);
  };

  const insertWriterMd = (prefix: string) => {
    const el = writerRef.current;
    if (!el) {
      setDocContent((c) => c + prefix);
      return;
    }
    const start = el.selectionStart ?? docContent.length;
    const end = el.selectionEnd ?? docContent.length;
    setDocContent(docContent.slice(0, start) + prefix + docContent.slice(end));
  };

  const wordCount = docContent.trim() ? docContent.trim().split(/\s+/).length : 0;
  const activeCellRaw = grid[selectedCell.r]?.[selectedCell.c] ?? '';

  const updateCell = (r: number, c: number, val: string) => {
    setGrid((prev) =>
      prev.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row)),
    );
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* Alternador Writer vs Calc */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          padding: '8px 10px',
          background: 'var(--yaru-surface)',
          borderBottom: '1px solid var(--yaru-border)',
        }}
      >
        <button
          type="button"
          className={`yaru-btn ${mode === 'writer' ? 'primary' : ''}`}
          style={{ flex: 1, fontSize: 12.5 }}
          onClick={() => setMode('writer')}
        >
          <FileText size={14} /> Writer (Documentos)
        </button>
        <button
          type="button"
          className={`yaru-btn ${mode === 'calc' ? 'primary' : ''}`}
          style={{ flex: 1, fontSize: 12.5 }}
          onClick={() => setMode('calc')}
        >
          <FileSpreadsheet size={14} /> Calc (Planilhas)
        </button>
      </div>

      {mode === 'writer' ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ display: 'flex', gap: 5, padding: '6px 10px', overflowX: 'auto', background: 'var(--yaru-surface-elevated)', borderBottom: '1px solid var(--yaru-border)' }}>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 8px', fontSize: 11.5, flexShrink: 0 }}
              onClick={() => {
                const p = `/home/ubuntu/Documentos/doc_${Math.floor(Date.now() / 1000) % 1000}.md`;
                setDocPath(p);
                setDocContent('# Novo Documento\n\nEscreva seu texto aqui.\n');
                setDocPreview(false);
              }}
            >
              <FilePlus2 size={13} /> Novo
            </button>
            {docFiles.slice(0, 6).map((f) => (
              <button
                key={f}
                type="button"
                className={`yaru-btn ${f === docPath ? 'primary' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11.5, flexShrink: 0 }}
                onClick={() => {
                  setDocPath(f);
                  setDocContent(readFile(vfs, f) ?? '');
                }}
              >
                {f.split('/').pop()}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 5, padding: '6px 10px', overflowX: 'auto', borderBottom: '1px solid var(--yaru-border)' }}>
            <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => insertWriterMd('\n# ')}>
              H1
            </button>
            <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => insertWriterMd('\n## ')}>
              H2
            </button>
            <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => insertWriterMd('**negrito**')}>
              B
            </button>
            <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => insertWriterMd('*itálico*')}>
              I
            </button>
            <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => insertWriterMd('\n- Item\n')}>
              Lista
            </button>
            <button type="button" className="yaru-btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={() => setDocPreview((v) => !v)}>
              {docPreview ? <Edit3 size={13} /> : <Eye size={13} />}
              {docPreview ? 'Editar' : 'Preview'}
            </button>
            <button
              type="button"
              className="yaru-btn primary"
              style={{ padding: '4px 8px', fontSize: 11.5 }}
              onClick={() => {
                const norm = normalizePath(docPath, '/home/ubuntu/Documentos');
                setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Documentos', true), norm, docContent, false));
                flashSaved();
              }}
            >
              <Save size={13} /> {savedFlag ? 'Salvo' : 'Salvar'}
            </button>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 8px', fontSize: 11.5 }}
              onClick={() => void exportFileToIphone(`${docPath.split('/').pop() || 'doc'}.md`, docContent)}
            >
              <Download size={13} />
            </button>
          </div>

          {docPreview ? (
            <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
              <MarkdownPreview text={docContent} />
            </div>
          ) : (
            <textarea
              ref={writerRef}
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              style={{
                flex: 1,
                width: '100%',
                border: 'none',
                outline: 'none',
                resize: 'none',
                padding: 12,
                background: 'var(--yaru-bg)',
                color: 'var(--yaru-text)',
                lineHeight: 1.55,
                fontSize: 16,
              }}
            />
          )}

          <div style={{ padding: '5px 10px', fontSize: 11, color: 'var(--yaru-text-dim)', borderTop: '1px solid var(--yaru-border)', display: 'flex', justifyContent: 'space-between' }}>
            <span>{docPath}</span>
            <span>{wordCount} palavras • {docContent.length} caracteres</span>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ display: 'flex', gap: 5, padding: '6px 10px', overflowX: 'auto', background: 'var(--yaru-surface-elevated)', borderBottom: '1px solid var(--yaru-border)' }}>
            {csvFiles.map((f) => (
              <button
                key={f}
                type="button"
                className={`yaru-btn ${f === sheetPath ? 'primary' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11.5, flexShrink: 0 }}
                onClick={() => {
                  setSheetPath(f);
                  setGrid(parseCsv(readFile(vfs, f) ?? ''));
                }}
              >
                {f.split('/').pop()}
              </button>
            ))}
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 8px', fontSize: 11.5, flexShrink: 0 }}
              onClick={() => setGrid((prev) => [...prev, Array(prev[0]?.length || 4).fill('')])}
            >
              <Plus size={12} /> Linha
            </button>
            <button
              type="button"
              className="yaru-btn primary"
              style={{ padding: '4px 8px', fontSize: 11.5, flexShrink: 0 }}
              onClick={() => {
                setVfs((prev) =>
                  writeFile(mkdir(prev, '/home/ubuntu/Documentos', true), sheetPath, serializeCsv(grid), false),
                );
                flashSaved();
              }}
            >
              <Save size={12} /> {savedFlag ? 'Salvo' : 'Salvar'}
            </button>
            <button
              type="button"
              className="yaru-btn"
              style={{ padding: '4px 8px', fontSize: 11.5, flexShrink: 0 }}
              onClick={() => void exportFileToIphone(sheetPath.split('/').pop() || 'planilha.csv', serializeCsv(grid))}
            >
              <Download size={12} /> CSV
            </button>
          </div>

          {/* Barra de Fórmula */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderBottom: '1px solid var(--yaru-border)', background: 'var(--yaru-surface)' }}>
            <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: '#22C55E', minWidth: 28 }}>
              {colLetter(selectedCell.c)}{selectedCell.r + 1}
            </span>
            <input
              className="yaru-input mono"
              value={activeCellRaw}
              onChange={(e) => updateCell(selectedCell.r, selectedCell.c, e.target.value)}
              placeholder="Valor ou fórmula (ex: =SUM(B2:B4))"
              style={{ fontSize: 16 }}
              autoCapitalize="off"
            />
          </div>

          {/* Grade da Planilha */}
          <div style={{ flex: 1, overflow: 'auto', padding: 8 }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12.5 }}>
              <thead>
                <tr>
                  <th style={{ width: 28, border: '1px solid var(--yaru-border)', background: 'var(--yaru-surface)', padding: 4 }}>#</th>
                  {(grid[0] || []).map((_, cIdx) => (
                    <th key={cIdx} style={{ border: '1px solid var(--yaru-border)', background: 'var(--yaru-surface)', padding: 4, minWidth: 74 }}>
                      {colLetter(cIdx)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.map((row, rIdx) => (
                  <tr key={rIdx}>
                    <td className="mono" style={{ border: '1px solid var(--yaru-border)', background: 'var(--yaru-surface)', textAlign: 'center', fontSize: 11 }}>
                      {rIdx + 1}
                    </td>
                    {row.map((cellRaw, cIdx) => {
                      const isSel = selectedCell.r === rIdx && selectedCell.c === cIdx;
                      const displayVal = cellRaw.trim().startsWith('=')
                        ? evaluateSheetFormula(cellRaw, grid)
                        : cellRaw;
                      return (
                        <td
                          key={cIdx}
                          onClick={() => setSelectedCell({ r: rIdx, c: cIdx })}
                          style={{
                            border: isSel ? '2px solid #22C55E' : '1px solid var(--yaru-border)',
                            padding: '6px 7px',
                            background: isSel ? 'rgba(34,197,94,0.12)' : 'transparent',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {displayVal}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
