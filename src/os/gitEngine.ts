import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { getNode, mkdir, normalizePath, readFile, removeNode, writeFile, type VfsNode } from './vfs';

export interface GitCommit {
  hash: string;
  author: string;
  message: string;
  timestamp: string;
  parent: string | null;
  files: Record<string, string>;
}

export interface GitRepoState {
  branch: string;
  branches: Record<string, string | null>;
  staged: Record<string, string | null>;
  commits: GitCommit[];
}

const DELETED_SENTINEL = '__GIT_DELETED__';

function ensureDirWrite(vfs: VfsNode, absPath: string, content: string): VfsNode {
  const norm = normalizePath(absPath, '/');
  const slash = norm.lastIndexOf('/');
  const parent = slash > 0 ? norm.slice(0, slash) : '/';
  const withDir = parent !== '/' ? mkdir(vfs, parent, true) : vfs;
  return writeFile(withDir, norm, content, false);
}

export function findGitRoot(vfs: VfsNode, cwd: string): string | null {
  let cur = normalizePath(cwd, '/home/ubuntu');
  while (true) {
    if (readFile(vfs, normalizePath('.git/repo.json', cur)) !== null) {
      return cur;
    }
    if (cur === '/') return null;
    const slash = cur.lastIndexOf('/');
    cur = slash > 0 ? cur.slice(0, slash) : '/';
  }
}

function loadRepo(vfs: VfsNode, root: string): GitRepoState | null {
  const raw = readFile(vfs, normalizePath('.git/repo.json', root));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GitRepoState;
  } catch {
    return null;
  }
}

function saveRepo(vfs: VfsNode, root: string, repo: GitRepoState): VfsNode {
  return ensureDirWrite(vfs, normalizePath('.git/repo.json', root), JSON.stringify(repo, null, 2));
}

function collectWorkingFiles(vfs: VfsNode, root: string): Record<string, string> {
  const rootNode = getNode(vfs, root);
  if (!rootNode || rootNode.type !== 'dir') return {};
  const result: Record<string, string> = {};

  function walk(node: VfsNode, rel: string) {
    if (node.name === '.git') return;
    if (node.type === 'file') {
      if (rel) result[rel] = node.content ?? '';
      return;
    }
    for (const child of Object.values(node.children || {})) {
      const nextRel = rel ? `${rel}/${child.name}` : child.name;
      walk(child, nextRel);
    }
  }
  for (const child of Object.values(rootNode.children || {})) {
    walk(child, child.name);
  }
  return result;
}

function getHeadSnapshot(repo: GitRepoState): Record<string, string> {
  const headHash = repo.branches[repo.branch];
  if (!headHash) return {};
  const c = repo.commits.find((cm) => cm.hash === headHash);
  return c ? { ...c.files } : {};
}

function shortHash(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(7, '0').slice(0, 7);
}

function computeSimpleDiff(path: string, oldText: string, newText: string): string {
  const oldLines = oldText.split(/\r?\n/);
  const newLines = newText.split(/\r?\n/);
  const lines: string[] = [
    `diff --git a/${path} b/${path}`,
    `--- a/${path}`,
    `+++ b/${path}`,
  ];
  const max = Math.max(oldLines.length, newLines.length);
  for (let i = 0; i < max; i++) {
    const a = oldLines[i];
    const b = newLines[i];
    if (a === b) continue;
    if (a !== undefined) lines.push(`- ${a}`);
    if (b !== undefined) lines.push(`+ ${b}`);
  }
  return lines.join('\n');
}

export function runGitCommand(
  args: string[],
  vfs: VfsNode,
  cwd: string,
  author = 'ubuntu',
): { output: string; vfs: VfsNode; cloneUrl?: string; cloneDir?: string } {
  const sub = args[0] || 'status';

  if (sub === 'clone') {
    const url = args[1];
    if (!url) {
      return { output: 'uso: git clone <https://github.com/usuario/repo> [pasta]', vfs };
    }
    const cleanRepoName = url
      .replace(/\.git$/i, '')
      .replace(/\/+$/, '')
      .split('/')
      .pop() || 'repo';
    const destDir = normalizePath(args[2] || cleanRepoName, cwd);
    return {
      output: `Clonando '${url}' em '${destDir}'...`,
      vfs,
      cloneUrl: url,
      cloneDir: destDir,
    };
  }

  if (sub === 'init') {
    const existing = loadRepo(vfs, cwd);
    if (existing) {
      return { output: `Repositório Git existente reinicializado em ${cwd}/.git/`, vfs };
    }
    const repo: GitRepoState = {
      branch: 'main',
      branches: { main: null },
      staged: {},
      commits: [],
    };
    const nextVfs = saveRepo(vfs, cwd, repo);
    return {
      output: `Repositório Git vazio inicializado em ${normalizePath('.git/', cwd)}`,
      vfs: nextVfs,
    };
  }

  const root = findGitRoot(vfs, cwd);
  if (!root) {
    return {
      output: `fatal: não é um repositório git (use 'git init' ou 'git clone <url>')`,
      vfs,
    };
  }
  const repo = loadRepo(vfs, root)!;

  switch (sub) {
    case 'status': {
      const work = collectWorkingFiles(vfs, root);
      const head = getHeadSnapshot(repo);
      const stagedChanges: string[] = [];
      const modifiedUnstaged: string[] = [];
      const untracked: string[] = [];

      const allPaths = Array.from(
        new Set([...Object.keys(work), ...Object.keys(head), ...Object.keys(repo.staged)]),
      ).sort();

      for (const p of allPaths) {
        const inWork = Object.prototype.hasOwnProperty.call(work, p) ? work[p] : null;
        const inHead = Object.prototype.hasOwnProperty.call(head, p) ? head[p] : null;
        const hasStaged = Object.prototype.hasOwnProperty.call(repo.staged, p);
        const stagedVal = hasStaged ? repo.staged[p] : undefined;

        if (hasStaged) {
          if (stagedVal === DELETED_SENTINEL) {
            if (inHead !== null) stagedChanges.push(`  apagado:     ${p}`);
          } else if (inHead === null) {
            stagedChanges.push(`  novo arquivo: ${p}`);
          } else if (stagedVal !== inHead) {
            stagedChanges.push(`  modificado:  ${p}`);
          }
          const expectedAfterStage = stagedVal === DELETED_SENTINEL ? null : stagedVal;
          if (inWork !== expectedAfterStage) {
            modifiedUnstaged.push(inWork === null ? `  apagado:     ${p}` : `  modificado:  ${p}`);
          }
        } else {
          if (inHead === null && inWork !== null) {
            untracked.push(`  ${p}`);
          } else if (inHead !== null && inWork !== inHead) {
            modifiedUnstaged.push(inWork === null ? `  apagado:     ${p}` : `  modificado:  ${p}`);
          }
        }
      }

      const out: string[] = [`No ramo ${repo.branch}`];
      if (!repo.branches[repo.branch]) out.push('Ainda não há commits');
      if (stagedChanges.length) {
        out.push('', 'Mudanças a serem submetidas:', ...stagedChanges);
      }
      if (modifiedUnstaged.length) {
        out.push('', 'Alterações não monitoradas para commit (use "git add ."):', ...modifiedUnstaged);
      }
      if (untracked.length) {
        out.push('', 'Arquivos não monitorados (use "git add <arquivo>"):', ...untracked);
      }
      if (!stagedChanges.length && !modifiedUnstaged.length && !untracked.length) {
        out.push('nada a submeter, árvore de trabalho limpa');
      }
      return { output: out.join('\n'), vfs };
    }

    case 'add': {
      const targets = args.slice(1);
      if (targets.length === 0) {
        return { output: 'Nada especificado, nada adicionado.\nDica: tente "git add ."', vfs };
      }
      const work = collectWorkingFiles(vfs, root);
      const head = getHeadSnapshot(repo);
      const nextStaged = { ...repo.staged };

      if (targets.includes('.') || targets.includes('-A') || targets.includes('--all')) {
        for (const [rel, content] of Object.entries(work)) {
          nextStaged[rel] = content;
        }
        for (const rel of Object.keys(head)) {
          if (!Object.prototype.hasOwnProperty.call(work, rel)) {
            nextStaged[rel] = DELETED_SENTINEL;
          }
        }
      } else {
        for (const t of targets) {
          const abs = normalizePath(t, cwd);
          const rel = abs === root ? '' : abs.startsWith(`${root}/`) ? abs.slice(root.length + 1) : '';
          if (!rel) continue;
          const fileContent = readFile(vfs, abs);
          if (fileContent !== null) {
            nextStaged[rel] = fileContent;
          } else if (Object.prototype.hasOwnProperty.call(head, rel)) {
            nextStaged[rel] = DELETED_SENTINEL;
          } else {
            return { output: `fatal: pathspec '${t}' não corresponde a nenhum arquivo`, vfs };
          }
        }
      }

      const nextRepo: GitRepoState = { ...repo, staged: nextStaged };
      return { output: '', vfs: saveRepo(vfs, root, nextRepo) };
    }

    case 'commit': {
      const mIdx = args.indexOf('-m');
      const message = mIdx >= 0 ? args.slice(mIdx + 1).join(' ').trim() : '';
      if (!message) {
        return { output: 'Abortando commit: informe a mensagem com git commit -m "mensagem"', vfs };
      }

      const head = getHeadSnapshot(repo);
      const nextFiles = { ...head };
      let changedCount = 0;

      for (const [rel, val] of Object.entries(repo.staged)) {
        if (val === DELETED_SENTINEL || val === null) {
          if (rel in nextFiles) {
            delete nextFiles[rel];
            changedCount++;
          }
        } else {
          if (nextFiles[rel] !== val) changedCount++;
          nextFiles[rel] = val;
        }
      }

      if (changedCount === 0 && Object.keys(repo.staged).length === 0) {
        return { output: 'Nada preparado para commit (use "git add ." antes).', vfs };
      }

      const parent = repo.branches[repo.branch] ?? null;
      const hash = shortHash(`${Date.now()}_${message}_${repo.commits.length}`);
      const commit: GitCommit = {
        hash,
        author: `${author} <${author}@ubuntu-mobile>`,
        message,
        timestamp: new Date().toISOString(),
        parent,
        files: nextFiles,
      };

      const nextRepo: GitRepoState = {
        ...repo,
        branches: { ...repo.branches, [repo.branch]: hash },
        staged: {},
        commits: [commit, ...repo.commits],
      };

      return {
        output: `[${repo.branch} ${hash}] ${message}\n ${changedCount} arquivo(s) alterados`,
        vfs: saveRepo(vfs, root, nextRepo),
      };
    }

    case 'log': {
      let curHash = repo.branches[repo.branch];
      if (!curHash) {
        return { output: `fatal: seu ramo atual '${repo.branch}' ainda não possui commits`, vfs };
      }
      const out: string[] = [];
      while (curHash) {
        const cm = repo.commits.find((c) => c.hash === curHash);
        if (!cm) break;
        out.push(
          `commit ${cm.hash}${cm.hash === repo.branches[repo.branch] ? ` (HEAD -> ${repo.branch})` : ''}`,
          `Author: ${cm.author}`,
          `Date:   ${cm.timestamp}`,
          ``,
          `    ${cm.message}`,
          ``,
        );
        curHash = cm.parent;
      }
      return { output: out.join('\n').trimEnd(), vfs };
    }

    case 'diff': {
      const work = collectWorkingFiles(vfs, root);
      const head = getHeadSnapshot(repo);
      const filterArg = args[1] ? normalizePath(args[1], cwd).slice(root.length + 1) : null;
      const diffs: string[] = [];
      const keys = Array.from(new Set([...Object.keys(work), ...Object.keys(head)])).sort();
      for (const k of keys) {
        if (filterArg && k !== filterArg) continue;
        const a = head[k] ?? '';
        const b = work[k] ?? '';
        if (a !== b) diffs.push(computeSimpleDiff(k, a, b));
      }
      return { output: diffs.join('\n\n') || '(sem diferenças com o último commit)', vfs };
    }

    case 'branch': {
      const name = args[1];
      if (!name) {
        const lines = Object.keys(repo.branches).map((b) =>
          b === repo.branch ? `* ${b}` : `  ${b}`,
        );
        return { output: lines.join('\n'), vfs };
      }
      if (name in repo.branches) {
        return { output: `fatal: um ramo chamado '${name}' já existe`, vfs };
      }
      const nextRepo: GitRepoState = {
        ...repo,
        branches: { ...repo.branches, [name]: repo.branches[repo.branch] ?? null },
      };
      return { output: `Ramo '${name}' criado.`, vfs: saveRepo(vfs, root, nextRepo) };
    }

    case 'checkout': {
      const createFlag = args[1] === '-b';
      const target = createFlag ? args[2] : args[1];
      if (!target) {
        return { output: 'uso: git checkout [-b] <ramo>', vfs };
      }
      let nextRepo = { ...repo };
      if (createFlag) {
        if (target in nextRepo.branches) {
          return { output: `fatal: um ramo chamado '${target}' já existe`, vfs };
        }
        nextRepo = {
          ...nextRepo,
          branch: target,
          branches: { ...nextRepo.branches, [target]: nextRepo.branches[repo.branch] ?? null },
        };
        return {
          output: `Trocado para um novo ramo '${target}'`,
          vfs: saveRepo(vfs, root, nextRepo),
        };
      }

      if (!(target in nextRepo.branches)) {
        return { output: `error: pathspec '${target}' não encontrado`, vfs };
      }

      const oldWork = collectWorkingFiles(vfs, root);
      nextRepo.branch = target;
      const targetSnapshot = getHeadSnapshot(nextRepo);

      let nextVfs = vfs;
      // Remove arquivos do branch antigo que não existem no target
      for (const rel of Object.keys(oldWork)) {
        if (!(rel in targetSnapshot)) {
          try {
            nextVfs = removeNode(nextVfs, normalizePath(rel, root), true);
          } catch {}
        }
      }
      // Escreve arquivos do commit de destino
      for (const [rel, content] of Object.entries(targetSnapshot)) {
        nextVfs = ensureDirWrite(nextVfs, normalizePath(rel, root), content);
      }

      nextVfs = saveRepo(nextVfs, root, nextRepo);
      return { output: `Trocado para o ramo '${target}'`, vfs: nextVfs };
    }

    default:
      return {
        output: `git '${sub}': comandos disponíveis: init | clone | status | add | commit -m | log | diff | branch | checkout`,
        vfs,
      };
  }
}

// ---------------------------------------------------------------------------
// GitHub Clone (Real Public Repos) & HTTP Curl
// ---------------------------------------------------------------------------

const TEXT_EXTENSIONS = [
  '.py', '.js', '.ts', '.tsx', '.jsx', '.c', '.cpp', '.cc', '.h', '.hpp',
  '.java', '.cs', '.go', '.rs', '.php', '.rb', '.lua', '.sql', '.swift',
  '.zig', '.html', '.htm', '.css', '.md', '.json', '.sh', '.bash', '.txt',
  '.yml', '.yaml', '.toml',
];

function isTextRepoFile(path: string): boolean {
  const lower = path.toLowerCase();
  const base = lower.split('/').pop() || '';
  if (['readme', 'license', 'makefile', 'dockerfile', '.gitignore'].includes(base)) return true;
  return TEXT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

async function httpGetTextOrJson(url: string): Promise<{ status: number; text: string }> {
  if (Capacitor.isNativePlatform()) {
    const resp = await CapacitorHttp.get({
      url,
      headers: {
        'User-Agent': 'Ubuntu-26.04-Mobile-iOS',
        Accept: 'application/vnd.github+json, text/plain, */*',
      },
      connectTimeout: 10000,
      readTimeout: 20000,
    });
    const text = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data);
    return { status: resp.status, text };
  }
  const resp = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json, text/plain, */*' },
  });
  return { status: resp.status, text: await resp.text() };
}

export async function cloneGitHubRepo(
  rawUrl: string,
  destDir: string,
  vfs: VfsNode,
): Promise<{ output: string; vfs: VfsNode }> {
  const m = rawUrl
    .trim()
    .replace(/\.git$/i, '')
    .match(/^(?:https?:\/\/github\.com\/)?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/.*)?$/i);
  if (!m) {
    return {
      output: `fatal: formato de repositório inválido '${rawUrl}'. Use https://github.com/usuario/repo`,
      vfs,
    };
  }
  const [, owner, repoName] = m;

  try {
    const treeResp = await httpGetTextOrJson(
      `https://api.github.com/repos/${owner}/${repoName}/git/trees/HEAD?recursive=1`,
    );
    if (treeResp.status >= 400) {
      return {
        output: `fatal: falha ao acessar GitHub (${owner}/${repoName}) — HTTP ${treeResp.status}`,
        vfs,
      };
    }

    const parsed = JSON.parse(treeResp.text) as {
      tree?: { path: string; type: string; size?: number }[];
    };
    const candidates = (parsed.tree || [])
      .filter((item) => item.type === 'blob' && isTextRepoFile(item.path) && (item.size ?? 0) <= 120_000)
      .slice(0, 25);

    if (candidates.length === 0) {
      return {
        output: `Aviso: nenhum arquivo de texto elegível encontrado em ${owner}/${repoName}.`,
        vfs,
      };
    }

    let nextVfs = mkdir(vfs, destDir, true);
    const clonedFiles: Record<string, string> = {};

    for (const item of candidates) {
      const rawFileUrl = `https://raw.githubusercontent.com/${owner}/${repoName}/HEAD/${item.path}`;
      const fResp = await httpGetTextOrJson(rawFileUrl);
      if (fResp.status < 400) {
        nextVfs = ensureDirWrite(nextVfs, normalizePath(item.path, destDir), fResp.text);
        clonedFiles[item.path] = fResp.text;
      }
    }

    const hash = shortHash(`clone_${owner}_${repoName}_${Date.now()}`);
    const repoState: GitRepoState = {
      branch: 'main',
      branches: { main: hash },
      staged: {},
      commits: [
        {
          hash,
          author: `${owner} <github.com/${owner}>`,
          message: `Clone de ${owner}/${repoName}`,
          timestamp: new Date().toISOString(),
          parent: null,
          files: clonedFiles,
        },
      ],
    };
    nextVfs = saveRepo(nextVfs, destDir, repoState);

    return {
      output: `Clonagem concluída: ${Object.keys(clonedFiles).length} arquivos baixados de '${owner}/${repoName}' em ${destDir}`,
      vfs: nextVfs,
    };
  } catch (err) {
    return {
      output: `fatal: erro de rede ao clonar '${rawUrl}': ${err instanceof Error ? err.message : String(err)}`,
      vfs,
    };
  }
}

export async function runCurlHttp(rawUrl: string): Promise<string> {
  const url = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const res = await httpGetTextOrJson(url);
    const ms = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
    const preview = res.text.length > 4000 ? `${res.text.slice(0, 4000)}\n... [truncado em 4000 chars]` : res.text;
    return `HTTP ${res.status} (${ms} ms) — ${url}\n\n${preview}`;
  } catch (err) {
    return `curl: erro ao acessar ${url}: ${err instanceof Error ? err.message : String(err)}`;
  }
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export async function pushFileToGitHub(opts: {
  repo: string;
  branch: string;
  filePathInRepo: string;
  content: string;
  message: string;
  token: string;
}): Promise<{ ok: boolean; message: string }> {
  const cleanRepo = opts.repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const cleanFile = opts.filePathInRepo.trim().replace(/^\/+/, '');
  const branch = opts.branch.trim() || 'main';
  const token = opts.token.trim();

  if (!cleanRepo.includes('/') || !cleanFile || !token) {
    return { ok: false, message: 'Informe repositório (usuario/repo), caminho do arquivo e Token (PAT).' };
  }

  const apiUrl = `https://api.github.com/repos/${cleanRepo}/contents/${cleanFile}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'Ubuntu-26.04-Mobile-iOS',
  };

  try {
    let existingSha: string | undefined;
    if (Capacitor.isNativePlatform()) {
      const check = await CapacitorHttp.get({ url: `${apiUrl}?ref=${encodeURIComponent(branch)}`, headers, connectTimeout: 8000, readTimeout: 15000 });
      if (check.status === 200 && check.data && typeof check.data === 'object' && 'sha' in check.data) {
        existingSha = String((check.data as { sha: string }).sha);
      }
      const putRes = await CapacitorHttp.request({
        method: 'PUT',
        url: apiUrl,
        headers,
        data: {
          message: opts.message.trim() || `Update ${cleanFile} via Ubuntu Mobile`,
          content: utf8ToBase64(opts.content),
          branch,
          ...(existingSha ? { sha: existingSha } : {}),
        },
        connectTimeout: 8000,
        readTimeout: 20000,
      });
      if (putRes.status >= 200 && putRes.status < 300) {
        return { ok: true, message: `Push concluído em ${cleanRepo}@${branch}:${cleanFile}` };
      }
      const errText = typeof putRes.data === 'string' ? putRes.data : JSON.stringify(putRes.data);
      return { ok: false, message: `GitHub HTTP ${putRes.status}: ${errText.slice(0, 180)}` };
    }

    const check = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
    if (check.ok) {
      const data = (await check.json()) as { sha?: string };
      existingSha = data.sha;
    }
    const put = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: opts.message.trim() || `Update ${cleanFile} via Ubuntu Mobile`,
        content: utf8ToBase64(opts.content),
        branch,
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    });
    if (put.ok) {
      return { ok: true, message: `Push concluído em ${cleanRepo}@${branch}:${cleanFile}` };
    }
    const errText = await put.text();
    return { ok: false, message: `GitHub HTTP ${put.status}: ${errText.slice(0, 180)}` };
  } catch (err) {
    return { ok: false, message: `Erro ao enviar ao GitHub: ${err instanceof Error ? err.message : String(err)}` };
  }
}
