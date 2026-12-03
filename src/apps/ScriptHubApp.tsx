import { Code2, Download, FileCode, PackageCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { mkdir, readFile, writeFile } from '../os/vfs';

interface CuratedScript {
  id: string;
  title: string;
  lang: 'Python' | 'Bash' | 'HTML/JS';
  filename: string;
  description: string;
  code: string;
}

const SCRIPT_CATALOG: CuratedScript[] = [
  {
    id: 'py_http',
    title: 'Servidor HTTP Estático',
    lang: 'Python',
    filename: 'http_server.py',
    description: 'Sobe servidor local rápido em Python 3 na porta 8000.',
    code: `import http.server\nimport socketserver\n\nPORT = 8000\nHandler = http.server.SimpleHTTPRequestHandler\nwith socketserver.TCPServer(("", PORT), Handler) as httpd:\n    print(f"Servindo em http://localhost:{PORT}")\n    httpd.serve_forever()\n`,
  },
  {
    id: 'py_passgen',
    title: 'Gerador de Senhas Seguras',
    lang: 'Python',
    filename: 'gen_pass.py',
    description: 'Gera senhas criptográficas aleatórias usando módulo secrets.',
    code: `import secrets\nimport string\n\nalphabet = string.ascii_letters + string.digits + "!@#$%^&*"\nfor i in range(5):\n    pwd = "".join(secrets.choice(alphabet) for _ in range(18))\n    print(f"Senha {i+1}: {pwd}")\n`,
  },
  {
    id: 'py_csv_sum',
    title: 'Analisador de CSV Financeiro',
    lang: 'Python',
    filename: 'analisar_csv.py',
    description: 'Lê ~/Documentos/financas.csv e calcula totais por categoria.',
    code: `import csv\n\npath = "/home/ubuntu/Documentos/financas.csv"\nwith open(path, "r", encoding="utf-8") as f:\n    rows = list(csv.DictReader(f))\nprint(f"Total de registros: {len(rows)}")\n`,
  },
  {
    id: 'py_sysinfo',
    title: 'Diagnóstico do Sistema',
    lang: 'Python',
    filename: 'sys_diag.py',
    description: 'Exibe resumo do ambiente Python e arquivos em ~/Projetos.',
    code: `import os\nimport sys\n\nprint("Python:", sys.version.split()[0])\nprint("Diretório atual:", os.getcwd())\nprint("Arquivos:", os.listdir("."))\n`,
  },
  {
    id: 'sh_backup',
    title: 'Script de Backup Automático',
    lang: 'Bash',
    filename: 'backup_home.sh',
    description: 'Compacta documentos e notas para um arquivo ZIP datado.',
    code: `#!/bin/bash\nset -e\necho "Iniciando backup de ~/Documentos..."\nzip ~/Documentos/backup_notas.zip ~/Documentos\necho "Backup finalizado com sucesso!"\n`,
  },
  {
    id: 'sh_git_quick',
    title: 'Commit Rápido Git',
    lang: 'Bash',
    filename: 'git_quick.sh',
    description: 'Executa git status, add . e commit com timestamp.',
    code: `#!/bin/bash\ngit status\ngit add .\ngit commit -m "chore: snapshot rapido"\necho "Pronto!"\n`,
  },
  {
    id: 'html_dashboard',
    title: 'Mini Dashboard HTML Responsivo',
    lang: 'HTML/JS',
    filename: 'mini_dashboard.html',
    description: 'Página HTML pronta para testar no Live Preview do DevTools.',
    code: `<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8" />\n<title>Dashboard Ubuntu</title>\n<style>\n  body { font-family: system-ui; background: #111827; color: #f9fafb; padding: 20px; }\n  .card { background: #1f2937; padding: 16px; border-radius: 12px; border: 1px solid #374151; }\n  button { background: #e95420; color: #fff; border: 0; padding: 10px 14px; border-radius: 8px; }\n</style>\n</head>\n<body>\n  <div class="card">\n    <h2>Ubuntu Live Preview</h2>\n    <p id="out">Clique no botão para testar console.log</p>\n    <button onclick="testar()">Testar Interação</button>\n  </div>\n  <script>\n    function testar(){\n      console.log('Botão clicado em', new Date().toLocaleTimeString());\n      document.getElementById('out').textContent = 'Funcionando ao vivo!';\n    }\n  </script>\n</body>\n</html>\n`,
  },
  {
    id: 'html_timer',
    title: 'Cronômetro Web App',
    lang: 'HTML/JS',
    filename: 'cronometro.html',
    description: 'Mini web app autossuficiente instalável como Web App no Ubuntu.',
    code: `<!DOCTYPE html>\n<html lang="pt-BR">\n<head><meta charset="utf-8"><title>Cronômetro</title></head>\n<body style="font-family:monospace;background:#0f172a;color:#fff;display:grid;place-items:center;height:100vh;margin:0">\n  <div style="text-align:center">\n    <h1 id="t">00:00</h1>\n    <button onclick="s=0">Zerar</button>\n  </div>\n  <script>let s=0;setInterval(()=>{s++;const m=String(Math.floor(s/60)).padStart(2,'0');const r=String(s%60).padStart(2,'0');t.textContent=m+':'+r},1000);</script>\n</body>\n</html>\n`,
  },
];

export function ScriptHubApp() {
  const { vfs, setVfs, openApp, showToast } = useUbuntu();
  const [filter, setFilter] = useState<'ALL' | CuratedScript['lang']>('ALL');
  const [selectedId, setSelectedId] = useState(SCRIPT_CATALOG[0].id);

  const visible = useMemo(
    () => (filter === 'ALL' ? SCRIPT_CATALOG : SCRIPT_CATALOG.filter((s) => s.lang === filter)),
    [filter],
  );
  const active = SCRIPT_CATALOG.find((s) => s.id === selectedId) || visible[0];

  const installScript = (script: CuratedScript) => {
    const dest = `/home/ubuntu/Projetos/${script.filename}`;
    setVfs((prev) => writeFile(mkdir(prev, '/home/ubuntu/Projetos', true), dest, script.code, false));
    showToast(`Instalado em ~/Projetos/${script.filename}`);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10, overflowY: 'auto' }}>
      <div className="yaru-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <FileCode size={15} color="var(--yaru-accent)" />
        <strong style={{ fontSize: 13.5, marginRight: 6 }}>Ubuntu Script Hub</strong>
        {(['ALL', 'Python', 'Bash', 'HTML/JS'] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            className={`yaru-btn ${filter === cat ? 'primary' : ''}`}
            style={{ padding: '5px 9px', fontSize: 11.5 }}
            onClick={() => setFilter(cat)}
          >
            {cat === 'ALL' ? 'Todos (8)' : cat}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 8 }}>
        {visible.map((s) => {
          const installed = readFile(vfs, `/home/ubuntu/Projetos/${s.filename}`) !== null;
          return (
            <div
              key={s.id}
              className="yaru-card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
                borderColor: active?.id === s.id ? 'var(--yaru-accent)' : undefined,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>{s.title}</strong>
                  <span className="yaru-pill" style={{ fontSize: 10 }}>{s.lang}</span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', marginTop: 4 }}>{s.description}</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="yaru-btn" style={{ flex: 1, fontSize: 11.5 }} onClick={() => setSelectedId(s.id)}>
                  <Code2 size={12} /> Código
                </button>
                <button
                  type="button"
                  className={`yaru-btn ${installed ? '' : 'primary'}`}
                  style={{ flex: 1, fontSize: 11.5 }}
                  onClick={() => installScript(s)}
                >
                  {installed ? <><PackageCheck size={12} /> Atualiz.</> : <><Download size={12} /> Instalar</>}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {active && (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <strong className="mono" style={{ fontSize: 12.5 }}>~/Projetos/{active.filename}</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="yaru-btn primary"
                style={{ padding: '5px 10px', fontSize: 12 }}
                onClick={() => {
                  installScript(active);
                  openApp('editor', `/home/ubuntu/Projetos/${active.filename}`);
                }}
              >
                Abrir no Editor
              </button>
            </div>
          </div>
          <pre className="mono" style={{ margin: 0, background: '#0B0B10', padding: 10, borderRadius: 8, fontSize: 11.5, overflowX: 'auto', maxHeight: 200 }}>
            {active.code}
          </pre>
        </div>
      )}
    </div>
  );
}
