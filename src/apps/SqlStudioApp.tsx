import { Database, Download, FileSpreadsheet, Play, Save } from 'lucide-react';
import { useMemo, useState } from 'react';
import { runSqlLocal } from '../os/codeRunner';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, mkdir, readFile, writeFile } from '../os/vfs';

export function csvToSqlScript(tableName: string, csvContent: string): string {
  const safeTable = tableName.replace(/[^a-zA-Z0-9_]/g, '_') || 'tabela';
  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return `-- CSV vazio`;

  const headers = lines[0].split(',').map((h) => h.trim().replace(/[^a-zA-Z0-9_]/g, '_') || 'col');
  const rows = lines.slice(1);
  const colsDef = headers.map((h) => `${h} TEXT`).join(', ');
  const stmts = [`CREATE TABLE ${safeTable} (${colsDef});`];

  for (const row of rows) {
    const cells = row.split(',').map((c) => `'${c.trim().replace(/'/g, "''")}'`);
    while (cells.length < headers.length) cells.push("''");
    stmts.push(`INSERT INTO ${safeTable} VALUES (${cells.slice(0, headers.length).join(', ')});`);
  }
  stmts.push(`SELECT * FROM ${safeTable};`);
  stmts.push(`SELECT COUNT(*) AS total_linhas FROM ${safeTable};`);
  return stmts.join('\n');
}

const DEFAULT_SQL = `CREATE TABLE projetos (id INT, nome TEXT, linguagem TEXT, status TEXT);
INSERT INTO projetos VALUES (1, 'Ubuntu Mobile', 'TypeScript', 'Ativo');
INSERT INTO projetos VALUES (2, 'Agent Notebook', 'Python', 'Ativo');
INSERT INTO projetos VALUES (3, 'Kernel Demo', 'C', 'Teste');
SELECT id, nome, linguagem FROM projetos WHERE status = 'Ativo' ORDER BY id ASC;
SELECT COUNT(*) AS total FROM projetos;`;

export function SqlStudioApp() {
  const { vfs, setVfs, showToast } = useUbuntu();
  const [sql, setSql] = useState(DEFAULT_SQL);
  const [output, setOutput] = useState('');
  const [isError, setIsError] = useState(false);

  const csvFiles = useMemo(() => findNodes(vfs, '/home/ubuntu', '*.csv'), [vfs]);

  const execute = () => {
    const res = runSqlLocal(sql);
    setOutput(res.output || '(Executado sem linhas de saída)');
    setIsError(res.isError);
  };

  const importCsv = (path: string) => {
    const raw = readFile(vfs, path);
    if (!raw) return;
    const base = path.split('/').pop()?.replace(/\.csv$/i, '') || 'dados';
    setSql(csvToSqlScript(base, raw));
    showToast(`CSV ${base} convertido para SQL!`);
  };

  const saveResult = () => {
    const dest = `/home/ubuntu/Documentos/consulta_${Date.now().toString(36)}.sql`;
    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Documentos', true), dest, sql, false));
    showToast(`Script salvo em ${dest}`);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 9 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" className="yaru-btn primary" onClick={execute}>
          <Play size={14} /> Executar SQL
        </button>
        <button type="button" className="yaru-btn" onClick={saveResult}>
          <Save size={14} /> Salvar .sql
        </button>
        <button
          type="button"
          className="yaru-btn"
          onClick={() => {
            if (!output) return;
            const dest = `/home/ubuntu/Documentos/resultado_sql_${Date.now().toString(36)}.txt`;
            setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Documentos', true), dest, output, false));
            showToast(`Saída salva em ${dest}`);
          }}
        >
          <Download size={14} /> Exportar Saída
        </button>
      </div>

      {csvFiles.length > 0 && (
        <div style={{ display: 'flex', gap: 5, overflowX: 'auto', alignItems: 'center', flexShrink: 0 }}>
          <span style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <FileSpreadsheet size={13} /> Importar CSV:
          </span>
          {csvFiles.map((fp) => (
            <button
              key={fp}
              type="button"
              className="yaru-btn mono"
              style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }}
              onClick={() => importCsv(fp)}
            >
              {fp.split('/').pop()}
            </button>
          ))}
        </div>
      )}

      <textarea
        className="yaru-input mono"
        rows={8}
        style={{ fontSize: 16, lineHeight: 1.45, flexShrink: 0 }}
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />

      <div
        className="yaru-card mono"
        style={{
          flex: 1,
          minHeight: 100,
          overflowY: 'auto',
          background: '#09090D',
          color: isError ? '#F87171' : '#A7F3D0',
          fontSize: 12,
          whiteSpace: 'pre',
        }}
      >
        {output || (
          <span style={{ color: '#9CA3AF', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Database size={13} /> Toque em &quot;Executar SQL&quot; para consultar tabelas SQLite locais.
          </span>
        )}
      </div>
    </div>
  );
}
