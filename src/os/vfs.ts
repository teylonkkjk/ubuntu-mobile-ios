import rawIsoData from './isoData.json';
import type { IsoData } from './types';

export const ISO_DATA = rawIsoData as IsoData;

export interface VfsNode {
  type: 'dir' | 'file';
  name: string;
  content?: string;
  mtime: number;
  permissions: string;
  owner: string;
  children?: Record<string, VfsNode>;
}

function makeFile(name: string, content: string, permissions = '-rw-r--r--', owner = 'ubuntu'): VfsNode {
  return {
    type: 'file',
    name,
    content,
    mtime: Date.now(),
    permissions,
    owner,
  };
}

function makeDir(name: string, children: Record<string, VfsNode> = {}, permissions = 'drwxr-xr-x', owner = 'ubuntu'): VfsNode {
  return {
    type: 'dir',
    name,
    mtime: Date.now(),
    permissions,
    owner,
    children,
  };
}

export function createInitialVfs(): VfsNode {
  const sysinfoScript = `#!/bin/bash
echo "=== Sistema Ubuntu 26.04.1 LTS Mobile ==="
uname -a
echo "Pacotes da ISO carregados: ${ISO_DATA.totalPackages}"
df -h
`;

  const helloPy = `# Exemplo Python (${ISO_DATA.pythonVersion} na ISO)
import math
nome = "Ubuntu ARM64"
print("Ubuntu 26.04 Resolute Raccoon rodando em:", nome)
print("Raiz de 2604 =", round(math.sqrt(2604), 4))
for i in [1, 2, 3]:
    print("Passo", i, "OK")
`;

  const welcomeTxt = `Bem-vindo ao Ubuntu 26.04.1 LTS ("Resolute Raccoon") Mobile!

Extraido diretamente de:
  ${ISO_DATA.sourceIso} (${ISO_DATA.isoSizeMB} MB)
  SquashFS: ${ISO_DATA.squashfsInodes} inodes
  GNOME Shell: ${ISO_DATA.gnomeVersion} | Yaru: ${ISO_DATA.yaruVersion}
  Kernel base ISO: ${ISO_DATA.kernelVersion}

Dica: Voce pode criar arquivos, rodar scripts Python/Node/Bash,
pesquisar todos os ${ISO_DATA.totalPackages} pacotes com "apt search <nome>"
ou editar este arquivo no Editor de Codigo e ver salvo aqui.
`;

  const bashrc = `# ~/.bashrc: executado pelo bash(1) para shells interativos.
export USER=ubuntu
export HOME=/home/ubuntu
export SHELL=/bin/bash
export LANG=pt_BR.UTF-8
export TERM=xterm-256color
alias ll='ls -la'
alias cls='clear'
`;

  const notesInit = `# Minhas Notas no Ubuntu Mobile

- Sistema adaptado direto da ISO ubuntu-26.04.1-desktop-amd64.iso
- Todos os arquivos criados em /home/ubuntu ficam salvos no aparelho
`;

  const sampleCsv = `Item,Valor,Qtd,Subtotal
Notebook Ubuntu,3500,1,=B2*C2
Teclado Mecânico,280,2,=B3*C3
Monitor 27,1200,1,=B4*C4
Total Gerais,,,=SUM(D2:D4)
Média Preço,=AVG(B2:B4),,
`;

  const sampleHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <style>
    body { font-family: system-ui, sans-serif; background: #18181b; color: #f4f4f5; padding: 20px; }
    .card { background: #27272a; border-radius: 14px; padding: 16px; border: 1px solid #3f3f46; }
    button { background: #E95420; color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Ubuntu 26.04 Mobile Web</h2>
    <p id="msg">HTML + CSS + JS rodando ao vivo no Ubuntu Mobile.</p>
    <button onclick="document.getElementById('msg').textContent = 'Clique detectado: ' + new Date().toLocaleTimeString()">Testar Interação</button>
  </div>
</body>
</html>
`;

  const sampleCpp = `#include <iostream>
#include <string>

int main() {
    std::string nome = "Ubuntu 26.04";
    std::cout << "C++ (GCC 13.2) compilado no " << nome << " Mobile!" << std::endl;
    for (int i = 1; i <= 4; i++) {
        std::cout << "  [" << i << "] 2^" << i << " = " << (1 << i) << std::endl;
    }
    return 0;
}
`;

  const sampleSql = `CREATE TABLE linguagens (id INT, nome TEXT, tipo TEXT);
INSERT INTO linguagens VALUES (1, 'Python 3.14', 'Interpretada');
INSERT INTO linguagens VALUES (2, 'C++ GCC 13', 'Compilada');
INSERT INTO linguagens VALUES (3, 'Rust 1.100', 'Compilada');
INSERT INTO linguagens VALUES (4, 'Go 1.27', 'Compilada');
SELECT id, nome, tipo FROM linguagens WHERE tipo = 'Compilada' ORDER BY id ASC;
SELECT COUNT(*) AS total_linguagens FROM linguagens;
`;

  return makeDir('/', {
    bin: makeDir('bin', {
      bash: makeFile('bash', '[ELF binary /bin/bash]', '-rwxr-xr-x', 'root'),
      sh: makeFile('sh', '[symlink -> bash]', 'lrwxrwxrwx', 'root'),
      python3: makeFile('python3', '[ELF binary /usr/bin/python3]', '-rwxr-xr-x', 'root'),
    }, 'drwxr-xr-x', 'root'),
    etc: makeDir('etc', {
      'os-release': makeFile('os-release', ISO_DATA.osReleaseText, '-rw-r--r--', 'root'),
      'lsb-release': makeFile(
        'lsb-release',
        'DISTRIB_ID=Ubuntu\nDISTRIB_RELEASE=26.04\nDISTRIB_CODENAME=resolute\nDISTRIB_DESCRIPTION="Ubuntu 26.04.1 LTS"\n',
        '-rw-r--r--',
        'root',
      ),
      hostname: makeFile('hostname', 'ubuntu-mobile\n', '-rw-r--r--', 'root'),
      passwd: makeFile(
        'passwd',
        'root:x:0:0:root:/root:/bin/bash\nubuntu:x:1000:1000:Ubuntu Mobile,,,:/home/ubuntu:/bin/bash\n',
        '-rw-r--r--',
        'root',
      ),
    }, 'drwxr-xr-x', 'root'),
    proc: makeDir('proc', {
      version: makeFile(
        'version',
        `Linux version ${ISO_DATA.kernelVersion} (ubuntu-mobile-bridge@arm64) (gcc 15.2) #30-Ubuntu SMP PREEMPT_DYNAMIC\n`,
        '-r--r--r--',
        'root',
      ),
      cpuinfo: makeFile(
        'cpuinfo',
        'processor\t: 0..5\nmodel name\t: Apple A18 (ARM64 iOS Host)\nCPU architecture: 8\nFeatures\t: fp asimd evtstrm aes pmull sha1 sha2 crc32\n',
        '-r--r--r--',
        'root',
      ),
      meminfo: makeFile(
        'meminfo',
        'MemTotal:        8192000 kB\nMemFree:         4820416 kB\nMemAvailable:    6144000 kB\nSwapTotal:             0 kB\n',
        '-r--r--r--',
        'root',
      ),
    }, 'dr-xr-xr-x', 'root'),
    usr: makeDir('usr', {
      share: makeDir('share', {
        backgrounds: makeDir('backgrounds', Object.fromEntries(
          ISO_DATA.wallpapers.map((w) => [
            w.src.split('/').pop() || `${w.id}.jpg`,
            makeFile(w.src.split('/').pop() || `${w.id}.jpg`, `[Wallpaper asset: ${w.name}]`, '-rw-r--r--', 'root'),
          ]),
        ), 'drwxr-xr-x', 'root'),
      }, 'drwxr-xr-x', 'root'),
    }, 'drwxr-xr-x', 'root'),
    var: makeDir('var', {
      log: makeDir('log', {
        'boot.log': makeFile(
          'boot.log',
          `[OK] Mounted SquashFS metadata (${ISO_DATA.squashfsInodes} inodes)\n[OK] Loaded ${ISO_DATA.totalPackages} apt package records\n[OK] Started GNOME Display Manager (GNOME ${ISO_DATA.gnomeVersion})\n[OK] Yaru ${ISO_DATA.yaruVersion} mobile shell ready\n`,
          '-rw-r--r--',
          'root',
        ),
      }, 'drwxr-xr-x', 'root'),
    }, 'drwxr-xr-x', 'root'),
    home: makeDir('home', {
      ubuntu: makeDir('ubuntu', {
        '.bashrc': makeFile('.bashrc', bashrc),
        'bem-vindo.txt': makeFile('bem-vindo.txt', welcomeTxt),
        'ola.py': makeFile('ola.py', helloPy, '-rwxr-xr-x'),
        'sysinfo.sh': makeFile('sysinfo.sh', sysinfoScript, '-rwxr-xr-x'),
        Documentos: makeDir('Documentos', {
          'notas.md': makeFile('notas.md', notesInit),
          'orcamento.csv': makeFile('orcamento.csv', sampleCsv),
        }),
        Downloads: makeDir('Downloads', {
          'vscode_1.109_arm64.deb': makeFile(
            'vscode_1.109_arm64.deb',
            JSON.stringify(
              {
                package: 'code',
                title: 'Visual Studio Code',
                version: '1.109.0-ubuntu26.04',
                architecture: 'arm64',
                size: '96.4 MB',
                maintainer: 'Microsoft / Ubuntu Mobile Port',
                description:
                  'Editor de código completo com explorador de arquivos, terminal integrado e execução de 25+ linguagens.',
              },
              null,
              2,
            ),
          ),
        }),
        Imagens: makeDir('Imagens', {}),
        Projetos: makeDir('Projetos', {
          'app.js': makeFile(
            'app.js',
            'console.log("Node.js no Ubuntu 26.04 Mobile!");\nconsole.log("2 + 2 =", 2 + 2);\n',
          ),
          'index.html': makeFile('index.html', sampleHtml),
          'main.cpp': makeFile('main.cpp', sampleCpp),
          'consulta.sql': makeFile('consulta.sql', sampleSql),
        }),
      }),
    }, 'drwxr-xr-x', 'root'),
    tmp: makeDir('tmp', {}, 'drwxrwxrwt', 'root'),
  }, 'drwxr-xr-x', 'root');
}

export function normalizePath(inputPath: string, cwd = '/home/ubuntu'): string {
  let raw = inputPath.trim();
  if (!raw || raw === '~') return '/home/ubuntu';
  if (raw.startsWith('~/')) raw = '/home/ubuntu/' + raw.slice(2);
  const full = raw.startsWith('/') ? raw : `${cwd}/${raw}`;
  const parts: string[] = [];
  for (const part of full.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return '/' + parts.join('/');
}

export function getNode(root: VfsNode, absPath: string): VfsNode | null {
  const norm = normalizePath(absPath, '/');
  if (norm === '/') return root;
  const parts = norm.slice(1).split('/');
  let cur: VfsNode | undefined = root;
  for (const p of parts) {
    if (!cur || cur.type !== 'dir' || !cur.children) return null;
    cur = cur.children[p];
  }
  return cur || null;
}

function cloneNode(node: VfsNode): VfsNode {
  return JSON.parse(JSON.stringify(node)) as VfsNode;
}

function getParentDir(root: VfsNode, absPath: string): { parent: VfsNode; name: string } | null {
  const norm = normalizePath(absPath, '/');
  if (norm === '/') return null;
  const parts = norm.slice(1).split('/');
  const name = parts.pop()!;
  const parentPath = '/' + parts.join('/');
  const parent = getNode(root, parentPath);
  if (!parent || parent.type !== 'dir') return null;
  return { parent, name };
}

export function listDir(root: VfsNode, absPath: string): VfsNode[] {
  const node = getNode(root, absPath);
  if (!node) return [];
  if (node.type === 'file') return [node];
  return Object.values(node.children || {}).sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function readFile(root: VfsNode, absPath: string): string | null {
  const node = getNode(root, absPath);
  if (!node || node.type !== 'file') return null;
  return node.content ?? '';
}

export function writeFile(root: VfsNode, absPath: string, content: string, append = false): VfsNode {
  const next = cloneNode(root);
  const norm = normalizePath(absPath, '/');
  const loc = getParentDir(next, norm);
  if (!loc || !loc.parent.children) {
    throw new Error(`Diretório pai não encontrado: ${norm}`);
  }
  const existing = loc.parent.children[loc.name];
  if (existing && existing.type === 'dir') {
    throw new Error(`${norm}: É um diretório`);
  }
  const finalContent = append && existing?.content ? existing.content + content : content;
  loc.parent.children[loc.name] = {
    type: 'file',
    name: loc.name,
    content: finalContent,
    mtime: Date.now(),
    permissions: existing?.permissions || '-rw-r--r--',
    owner: existing?.owner || 'ubuntu',
  };
  return next;
}

export function mkdir(root: VfsNode, absPath: string, recursive = false): VfsNode {
  const next = cloneNode(root);
  const norm = normalizePath(absPath, '/');
  if (norm === '/') return next;
  const parts = norm.slice(1).split('/');
  let cur = next;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!cur.children) cur.children = {};
    const existing = cur.children[part];
    if (!existing) {
      if (!recursive && i < parts.length - 1) {
        throw new Error(`mkdir: não é possível criar diretório '${norm}': Arquivo ou diretório inexistente`);
      }
      cur.children[part] = makeDir(part, {});
    } else if (existing.type !== 'dir') {
      throw new Error(`mkdir: '${part}' existe e é um arquivo`);
    }
    cur = cur.children[part];
  }
  return next;
}

export function removeNode(root: VfsNode, absPath: string, recursive = false): VfsNode {
  const next = cloneNode(root);
  const norm = normalizePath(absPath, '/');
  if (norm === '/' || norm === '/home' || norm === '/home/ubuntu') {
    throw new Error(`rm: operação bloqueada em '${norm}'`);
  }
  const loc = getParentDir(next, norm);
  if (!loc || !loc.parent.children || !loc.parent.children[loc.name]) {
    throw new Error(`rm: não foi possível remover '${norm}': Arquivo ou diretório inexistente`);
  }
  const target = loc.parent.children[loc.name];
  if (target.type === 'dir' && !recursive && Object.keys(target.children || {}).length > 0) {
    throw new Error(`rm: não foi possível remover '${norm}': É um diretório (use -r)`);
  }
  delete loc.parent.children[loc.name];
  return next;
}

export function copyOrMoveNode(
  root: VfsNode,
  srcAbs: string,
  dstAbs: string,
  move = false,
): VfsNode {
  let next = cloneNode(root);
  const srcNorm = normalizePath(srcAbs, '/');
  let dstNorm = normalizePath(dstAbs, '/');

  const srcNode = getNode(next, srcNorm);
  if (!srcNode) throw new Error(`Origem inexistente: ${srcAbs}`);

  const dstExisting = getNode(next, dstNorm);
  if (dstExisting && dstExisting.type === 'dir') {
    dstNorm = normalizePath(`${dstNorm}/${srcNode.name}`, '/');
  }

  const dstLoc = getParentDir(next, dstNorm);
  if (!dstLoc || !dstLoc.parent.children) {
    throw new Error(`Destino inválido: ${dstAbs}`);
  }

  const copied = cloneNode(srcNode);
  copied.name = dstLoc.name;
  copied.mtime = Date.now();
  dstLoc.parent.children[dstLoc.name] = copied;

  if (move) {
    next = removeNode(next, srcNorm, true);
  }
  return next;
}

export function findNodes(root: VfsNode, startAbs: string, pattern?: string): string[] {
  const startNode = getNode(root, startAbs);
  if (!startNode) return [];
  const normStart = normalizePath(startAbs, '/');
  const results: string[] = [];
  const regex = pattern
    ? new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i')
    : null;

  function walk(node: VfsNode, path: string) {
    if (!regex || regex.test(node.name)) {
      results.push(path);
    }
    if (node.type === 'dir' && node.children) {
      for (const child of Object.values(node.children).sort((a, b) => a.name.localeCompare(b.name))) {
        const childPath = path === '/' ? `/${child.name}` : `${path}/${child.name}`;
        walk(child, childPath);
      }
    }
  }
  walk(startNode, normStart);
  return results;
}

export function treeFormat(root: VfsNode, startAbs: string, maxDepth = 4): string {
  const node = getNode(root, startAbs);
  if (!node) return `${startAbs} [não encontrado]`;
  const lines: string[] = [startAbs];

  function walk(cur: VfsNode, prefix: string, depth: number) {
    if (cur.type !== 'dir' || !cur.children || depth >= maxDepth) return;
    const entries = Object.values(cur.children).sort((a, b) => a.name.localeCompare(b.name));
    entries.forEach((child, idx) => {
      const last = idx === entries.length - 1;
      lines.push(`${prefix}${last ? '└── ' : '├── '}${child.name}${child.type === 'dir' ? '/' : ''}`);
      if (child.type === 'dir') {
        walk(child, prefix + (last ? '    ' : '│   '), depth + 1);
      }
    });
  }
  walk(node, '', 0);
  return lines.join('\n');
}

export function getVfsStats(root: VfsNode): { files: number; dirs: number; bytes: number } {
  let files = 0;
  let dirs = 0;
  let bytes = 0;
  function walk(n: VfsNode) {
    if (n.type === 'dir') {
      dirs++;
      Object.values(n.children || {}).forEach(walk);
    } else {
      files++;
      bytes += (n.content || '').length;
    }
  }
  walk(root);
  return { files, dirs, bytes };
}

export const TRASH_FILES_DIR = '/home/ubuntu/.local/share/Trash/files';
export const TRASH_META_PATH = '/home/ubuntu/.local/share/Trash/metadata.json';

export interface TrashRecord {
  trashName: string;
  originalPath: string;
  deletedAt: number;
  isDir: boolean;
}

function triadToRwx(digit: number): string {
  return (
    (digit & 4 ? 'r' : '-') +
    (digit & 2 ? 'w' : '-') +
    (digit & 1 ? 'x' : '-')
  );
}

export function chmodNode(root: VfsNode, absPath: string, modeStr: string): VfsNode {
  const norm = normalizePath(absPath, '/');
  const next = cloneNode(root);
  const target = getNode(next, norm);
  if (!target) throw new Error(`chmod: impossível acessar '${absPath}': Arquivo ou diretório inexistente`);

  const prefix = target.type === 'dir' ? 'd' : '-';
  const curPerm = (target.permissions || (target.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--')).slice(1, 10).padEnd(9, '-');

  let nextBits = curPerm;
  const octalMatch = modeStr.trim().match(/^0?([0-7]{3})$/);
  if (octalMatch) {
    const digits = octalMatch[1].split('').map((d) => Number(d));
    nextBits = triadToRwx(digits[0]) + triadToRwx(digits[1]) + triadToRwx(digits[2]);
  } else {
    const symMatch = modeStr.trim().match(/^([ugoa]*)([+-])([rwx]+)$/);
    if (!symMatch) {
      throw new Error(`chmod: modo inválido '${modeStr}'`);
    }
    const who = symMatch[1] || 'a';
    const op = symMatch[2];
    const flags = symMatch[3];
    const chars = nextBits.split('');
    const groups = [
      { key: 'u', offset: 0 },
      { key: 'g', offset: 3 },
      { key: 'o', offset: 6 },
    ];
    for (const grp of groups) {
      if (who.includes('a') || who.includes(grp.key)) {
        if (flags.includes('r')) chars[grp.offset] = op === '+' ? 'r' : '-';
        if (flags.includes('w')) chars[grp.offset + 1] = op === '+' ? 'w' : '-';
        if (flags.includes('x')) chars[grp.offset + 2] = op === '+' ? 'x' : '-';
      }
    }
    nextBits = chars.join('');
  }

  target.permissions = `${prefix}${nextBits}`;
  target.mtime = Date.now();
  return next;
}

export function chownNode(root: VfsNode, absPath: string, owner: string): VfsNode {
  const cleanOwner = owner.split(':')[0].trim();
  if (!cleanOwner) throw new Error('chown: usuário inválido');
  const norm = normalizePath(absPath, '/');
  const next = cloneNode(root);
  const target = getNode(next, norm);
  if (!target) throw new Error(`chown: impossível acessar '${absPath}': Arquivo ou diretório inexistente`);
  target.owner = cleanOwner;
  target.mtime = Date.now();
  return next;
}

export function listTrash(root: VfsNode): TrashRecord[] {
  const raw = readFile(root, TRASH_META_PATH);
  let records: TrashRecord[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) records = parsed as TrashRecord[];
    } catch {
      records = [];
    }
  }
  const dir = getNode(root, TRASH_FILES_DIR);
  const existingNames = new Set(Object.keys(dir?.children || {}));
  return records.filter((r) => existingNames.has(r.trashName));
}

export function moveToTrash(root: VfsNode, absPath: string): { vfs: VfsNode; record: TrashRecord } {
  const norm = normalizePath(absPath, '/');
  if (norm === '/' || norm === '/home' || norm === '/home/ubuntu' || norm.startsWith('/home/ubuntu/.local/share/Trash')) {
    throw new Error(`Não é permitido mover '${norm}' para a Lixeira.`);
  }
  const srcNode = getNode(root, norm);
  if (!srcNode) throw new Error(`Arquivo ou pasta não encontrado: ${norm}`);

  let next = mkdir(root, TRASH_FILES_DIR, true);
  const trashDir = getNode(next, TRASH_FILES_DIR);
  let trashName = srcNode.name;
  if (trashDir?.children?.[trashName]) {
    trashName = `${srcNode.name}_${Date.now().toString(36)}`;
  }

  const trashPath = `${TRASH_FILES_DIR}/${trashName}`;
  next = copyOrMoveNode(next, norm, trashPath, true);

  const record: TrashRecord = {
    trashName,
    originalPath: norm,
    deletedAt: Date.now(),
    isDir: srcNode.type === 'dir',
  };
  const existing = listTrash(next).filter((r) => r.trashName !== trashName);
  next = writeFile(next, TRASH_META_PATH, JSON.stringify([record, ...existing], null, 2), false);
  return { vfs: next, record };
}

export function restoreFromTrash(root: VfsNode, trashName: string): { vfs: VfsNode; restoredPath: string } {
  const records = listTrash(root);
  const rec = records.find((r) => r.trashName === trashName);
  const srcPath = `${TRASH_FILES_DIR}/${trashName}`;
  const srcNode = getNode(root, srcPath);
  if (!srcNode) throw new Error(`Item não encontrado na Lixeira: ${trashName}`);

  const targetPath = rec?.originalPath || `/home/ubuntu/${trashName}`;
  const lastSlash = targetPath.lastIndexOf('/');
  const parentDir = lastSlash > 0 ? targetPath.slice(0, lastSlash) : '/';

  let next = mkdir(root, parentDir, true);
  next = copyOrMoveNode(next, srcPath, targetPath, true);
  const remaining = records.filter((r) => r.trashName !== trashName);
  next = writeFile(next, TRASH_META_PATH, JSON.stringify(remaining, null, 2), false);
  return { vfs: next, restoredPath: targetPath };
}

export function emptyTrash(root: VfsNode): VfsNode {
  let next = mkdir(root, TRASH_FILES_DIR, true);
  const trashDir = getNode(next, TRASH_FILES_DIR);
  if (trashDir) {
    trashDir.children = {};
    trashDir.mtime = Date.now();
  }
  next = writeFile(next, TRASH_META_PATH, '[]', false);
  return next;
}

export function getNodeSizeBytes(root: VfsNode, absPath: string): number {
  const node = getNode(root, absPath);
  if (!node) return 0;
  let total = 0;
  function walk(n: VfsNode) {
    if (n.type === 'dir') {
      Object.values(n.children || {}).forEach(walk);
    } else {
      total += (n.content || '').length;
    }
  }
  walk(node);
  return total;
}
