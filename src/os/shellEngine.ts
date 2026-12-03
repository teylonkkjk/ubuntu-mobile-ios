import {
  chmodNode,
  chownNode,
  copyOrMoveNode,
  emptyTrash,
  findNodes,
  getNode,
  getNodeSizeBytes,
  getVfsStats,
  ISO_DATA,
  listDir,
  listTrash,
  mkdir,
  moveToTrash,
  normalizePath,
  readFile,
  removeNode,
  restoreFromTrash,
  treeFormat,
  writeFile,
  type VfsNode,
} from './vfs';
import {
  appendJournal,
  getDmesgOutput,
  runCrontab,
  runJournalctl,
  runSystemctl,
  runUfw,
} from './systemServices';
import { APP_STORE_CATALOG, findCatalogApp, normalizeAppUrl } from './appStoreCatalog';
import { runJavaScript, runPython, runSqlLocal } from './codeRunner';
import { runDockerCommand } from './dockerEngine';
import { runGitCommand } from './gitEngine';
import { LANGUAGE_CATALOG } from './remoteCompiler';
import type { AppId, CustomAppCategory } from './types';
import { zipVfsPath } from './zipEngine';

export interface ShellContext {
  vfs: VfsNode;
  cwd: string;
  userName: string;
  hostname: string;
  history: string[];
  installedExtra: string[];
  uptimeSec: number;
}

export type ShellSideEffect =
  | { type: 'clear' }
  | { type: 'openApp'; appId: AppId; filePath?: string }
  | { type: 'runRemoteCode'; filePath: string; languageId: string; commandLabel: string }
  | { type: 'gitClone'; url: string; destDir: string }
  | { type: 'httpCurl'; url: string }
  | { type: 'unzipFile'; zipPath: string; destDir: string }
  | {
      type: 'installCustomApp';
      name: string;
      target: string;
      description: string;
      category: CustomAppCategory;
      emoji: string;
      color: string;
      openMode: 'native' | 'embed';
    }
  | { type: 'uninstallCustomApp'; idOrName: string }
  | { type: 'openNano'; filePath: string }
  | { type: 'startRepl'; lang: 'python' | 'node' }
  | { type: 'reboot' }
  | { type: 'lock' };

export interface ShellResult {
  output: string;
  vfs: VfsNode;
  cwd: string;
  installedExtra: string[];
  effects: ShellSideEffect[];
}

function tokenizeArgs(cmd: string, env: Record<string, string>): string[] {
  const args: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  let hasToken = false;

  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === '\\' && quote === '"' && i + 1 < cmd.length) {
        cur += cmd[++i];
      } else {
        cur += ch;
      }
      hasToken = true;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      hasToken = true;
    } else if (/\s/.test(ch)) {
      if (hasToken) {
        args.push(cur);
        cur = '';
        hasToken = false;
      }
    } else {
      cur += ch;
      hasToken = true;
    }
  }
  if (hasToken) args.push(cur);

  return args.map((arg) =>
    arg.replace(/\$([A-Z_][A-Z0-9_]*)/g, (_, name: string) => env[name] ?? ''),
  );
}

function splitTopLevel(line: string, sep: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (line.slice(i, i + sep.length) === sep) {
      parts.push(cur.trim());
      cur = '';
      i += sep.length - 1;
      continue;
    }
    cur += ch;
  }
  parts.push(cur.trim());
  return parts.filter(Boolean);
}

function runSingleCommand(
  rawCmd: string,
  stdin: string,
  state: ShellContext,
  effects: ShellSideEffect[],
  depth = 0,
): { output: string; vfs: VfsNode; cwd: string; installedExtra: string[] } {
  if (depth > 8) {
    return {
      output: 'bash: limite máximo de recursão atingido',
      vfs: state.vfs,
      cwd: state.cwd,
      installedExtra: state.installedExtra,
    };
  }

  const env: Record<string, string> = {
    USER: state.userName,
    HOME: '/home/ubuntu',
    PWD: state.cwd,
    SHELL: '/bin/bash',
    HOSTNAME: state.hostname,
    LANG: 'pt_BR.UTF-8',
  };

  const args = tokenizeArgs(rawCmd, env);
  if (args.length === 0) {
    return { output: '', vfs: state.vfs, cwd: state.cwd, installedExtra: state.installedExtra };
  }

  const cmd = args[0];
  const rest = args.slice(1);
  let vfs = state.vfs;
  let cwd = state.cwd;
  let installedExtra = state.installedExtra;

  const outLines: string[] = [];

  switch (cmd) {
    case 'help':
      outLines.push(
        'Ubuntu 26.04.1 LTS ("Resolute Raccoon") Mobile — Comandos disponíveis:',
        '  Navegação & Arquivos: pwd, ls [-la], cd, mkdir [-p], touch, cat, head, tail, wc, rm [-r], cp, mv, du [-sh], tree, find, grep, trash',
        '  Permissões & Texto  : sudo, su, chmod, chown, useradd, which, base64 [-d], sort [-r], uniq, rev, sed',
        '  Sistema & Serviços  : systemctl, journalctl, ufw, crontab, dmesg, docker, htop, neofetch, uname [-a], lsb_release, whoami, id, free, df, ps, env',
        '  Pacotes (1829 reais): dpkg -l [filtro], apt search <nome>, apt show <nome>, apt install <nome|code>, apt list',
        '  Instalar Qualquer App: snap find [filtro], snap install <app|url>, snap remove <app>, install-app <Nome> <URL>',
        '  25+ Linguagens      : python3 [arq|--real], node [arq], ts-node, gcc, g++, javac, java, rustc, go, php, ruby, lua, swift, zig, perl, sqlite3, bash, langs',
        '  Git, Web & Arquivos : git (init, clone, status, add, commit, log, diff, branch, checkout), zip, unzip, curl <url>, ssh, nano <arq>',
        '  Apps & Sistema      : chromium/chrome, docs, gallery, media, paint, postman, remotepc, services, clock, weather, camera, devtools, vault, tasks, sqlstudio, qr, ai, nettools, games, code, nautilus, clear, reboot',
      );
      break;

    case 'langs':
      outLines.push(`Compiladores & Linguagens suportados (${LANGUAGE_CATALOG.length}):`);
      for (const spec of LANGUAGE_CATALOG) {
        outLines.push(
          `  ${spec.label.padEnd(15)} (${spec.extensions.join(', ').padEnd(16)}) -> ${spec.runtimeLabel}${spec.hasOfflineFallback ? ' [+Offline]' : ''}`,
        );
      }
      break;

    case 'pwd':
      outLines.push(cwd);
      break;

    case 'clear':
      effects.push({ type: 'clear' });
      break;

    case 'whoami':
      outLines.push(state.userName);
      break;

    case 'id':
      outLines.push(`uid=1000(${state.userName}) gid=1000(${state.userName}) groups=1000(${state.userName}),27(sudo),100(users)`);
      break;

    case 'hostname':
      outLines.push(state.hostname);
      break;

    case 'date':
      outLines.push(new Date().toString());
      break;

    case 'uptime': {
      const mins = Math.max(1, Math.floor(state.uptimeSec / 60));
      outLines.push(` up ${mins} min,  1 user,  load average: 0.14, 0.18, 0.12`);
      break;
    }

    case 'env':
      for (const [k, v] of Object.entries(env)) outLines.push(`${k}=${v}`);
      break;

    case 'history':
      state.history.forEach((h, i) => outLines.push(`${String(i + 1).padStart(4, ' ')}  ${h}`));
      break;

    case 'uname':
      if (rest.includes('-a')) {
        outLines.push(
          `Linux ${state.hostname} ${ISO_DATA.kernelVersion} #30-Ubuntu SMP PREEMPT_DYNAMIC aarch64 (adapted from amd64 ISO) GNU/Linux`,
        );
      } else if (rest.includes('-r')) {
        outLines.push(ISO_DATA.kernelVersion);
      } else if (rest.includes('-m')) {
        outLines.push('aarch64 (iOS Host) / amd64 ISO manifest');
      } else {
        outLines.push('Linux');
      }
      break;

    case 'lsb_release':
      outLines.push(
        'Distributor ID:\tUbuntu',
        'Description:\tUbuntu 26.04.1 LTS (Resolute Raccoon)',
        'Release:\t26.04',
        'Codename:\tresolute',
      );
      break;

    case 'neofetch':
    case 'fastfetch': {
      const totalPkgs = ISO_DATA.totalPackages + installedExtra.length;
      outLines.push(
        `            .-/+oossssoo+/-.               ${state.userName}@${state.hostname}`,
        `        \`:+ssssssssssssssssss+:\`           ----------------------`,
        `      -+ssssssssssssssssssyyssss+-         SO: Ubuntu 26.04.1 LTS (Resolute Raccoon)`,
        `    .ossssssssssssssssssdMMMNysssso.       Base ISO: ${ISO_DATA.sourceIso} (${ISO_DATA.isoSizeMB} MB)`,
        `   /ssssssssssshdmmNNmmyNMMMMhssssss/      Host: Apple iPhone (iOS ARM64)`,
        `  +ssssssssshmydMMMMMMMNddddyssssssss+     Kernel: Linux ${ISO_DATA.kernelVersion}`,
        ` /sssssssshNMMMyhhyyyyhmNMMMNhssssssss/    Pacotes: ${totalPkgs} (dpkg ISO + ${installedExtra.length} extras)`,
        `.ssssssssdMMMNhsssssssssshNMMMdssssssss.   Shell: bash ${ISO_DATA.bashVersion}`,
        `+sssshhhyNMMNyssssssssssssyNMMMysssssss+   DE: GNOME ${ISO_DATA.gnomeVersion} (Mobile Touch)`,
        `ossyNMMMNyMMhsssssssssssssshmmmhssssssso   Tema: Yaru ${ISO_DATA.yaruVersion}`,
        `ossyNMMMNyMMhsssssssssssssshmmmhssssssso   SquashFS: ${ISO_DATA.squashfsInodes} inodes lidos`,
        `+sssshhhyNMMNyssssssssssssyNMMMysssssss+   Memória: 8.0 GiB Unified`,
      );
      break;
    }

    case 'free':
      outLines.push(
        '               total        used        free      shared  buff/cache   available',
        'Mem:         8192000     1843200     4820416       94208     1528384     6144000',
        'Swap:              0           0           0',
      );
      break;

    case 'df': {
      const stats = getVfsStats(vfs);
      const usedKb = Math.max(128, Math.ceil(stats.bytes / 1024));
      outLines.push(
        'Filesystem      Size  Used Avail Use% Mounted on',
        `/dev/ios-vfs     32G  ${usedKb}K   32G   1% /`,
        `minimal.squashfs 3.2G  3.2G     0 100% /rofs (${ISO_DATA.squashfsInodes} inodes)`,
      );
      break;
    }

    case 'ps':
      outLines.push(
        '  PID TTY          TIME CMD',
        '    1 ?        00:00:01 systemd (259.5)',
        '  214 ?        00:00:03 gnome-shell (50.1)',
        '  508 pts/0    00:00:00 bash',
      );
      break;

    case 'cd': {
      const target = normalizePath(rest[0] || '/home/ubuntu', cwd);
      const node = getNode(vfs, target);
      if (!node) {
        outLines.push(`bash: cd: ${rest[0] || target}: Arquivo ou diretório inexistente`);
      } else if (node.type !== 'dir') {
        outLines.push(`bash: cd: ${rest[0]}: Não é um diretório`);
      } else {
        cwd = target;
      }
      break;
    }

    case 'ls': {
      const flags = rest.filter((a) => a.startsWith('-')).join('');
      const showAll = flags.includes('a');
      const longFmt = flags.includes('l');
      const pathArg = rest.find((a) => !a.startsWith('-')) || '.';
      const target = normalizePath(pathArg, cwd);
      const node = getNode(vfs, target);
      if (!node) {
        outLines.push(`ls: não foi possível acessar '${pathArg}': Arquivo ou diretório inexistente`);
      } else {
        const items = listDir(vfs, target).filter((item) =>
          showAll ? true : !item.name.startsWith('.'),
        );
        if (longFmt) {
          if (showAll && node.type === 'dir') {
            outLines.push('drwxr-xr-x ubuntu ubuntu       0 .');
            outLines.push('drwxr-xr-x ubuntu ubuntu       0 ..');
          }
          for (const item of items) {
            const size = item.type === 'dir' ? Object.keys(item.children || {}).length : (item.content || '').length;
            outLines.push(
              `${item.permissions} ${item.owner.padEnd(6)} ${String(size).padStart(7)} ${item.name}${item.type === 'dir' ? '/' : ''}`,
            );
          }
        } else {
          outLines.push(items.map((i) => (i.type === 'dir' ? `${i.name}/` : i.name)).join('  '));
        }
      }
      break;
    }

    case 'mkdir': {
      const recursive = rest.some((a) => a.includes('p'));
      const targets = rest.filter((a) => !a.startsWith('-'));
      for (const t of targets) {
        try {
          vfs = mkdir(vfs, normalizePath(t, cwd), recursive);
        } catch (err) {
          outLines.push(err instanceof Error ? err.message : String(err));
        }
      }
      break;
    }

    case 'touch': {
      const targets = rest.filter((a) => !a.startsWith('-'));
      for (const t of targets) {
        const abs = normalizePath(t, cwd);
        const existing = readFile(vfs, abs);
        vfs = writeFile(vfs, abs, existing ?? '', false);
      }
      break;
    }

    case 'cat': {
      if (rest.length === 0) {
        if (stdin) outLines.push(stdin);
      } else {
        for (const t of rest) {
          const content = readFile(vfs, normalizePath(t, cwd));
          if (content === null) {
            outLines.push(`cat: ${t}: Arquivo inexistente ou é um diretório`);
          } else {
            outLines.push(content.replace(/\n$/, ''));
          }
        }
      }
      break;
    }

    case 'head':
    case 'tail': {
      const nFlag = rest.find((a) => /^-\d+$/.test(a));
      const count = nFlag ? Number.parseInt(nFlag.slice(1), 10) : 10;
      const fileArg = rest.find((a) => !a.startsWith('-'));
      const content = fileArg ? readFile(vfs, normalizePath(fileArg, cwd)) : stdin;
      if (content === null) {
        outLines.push(`${cmd}: ${fileArg}: Arquivo não encontrado`);
      } else {
        const lines = content.split('\n');
        outLines.push(...(cmd === 'head' ? lines.slice(0, count) : lines.slice(-count)));
      }
      break;
    }

    case 'wc': {
      const fileArg = rest.find((a) => !a.startsWith('-'));
      const content = fileArg ? readFile(vfs, normalizePath(fileArg, cwd)) : stdin;
      if (content === null) {
        outLines.push(`wc: ${fileArg}: Arquivo não encontrado`);
      } else {
        const lineCount = content ? content.split('\n').length : 0;
        const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
        outLines.push(` ${lineCount}  ${wordCount}  ${content.length} ${fileArg || ''}`);
      }
      break;
    }

    case 'rm': {
      const rec = rest.some((a) => a.startsWith('-') && (a.includes('r') || a.includes('R')));
      const force = rest.some((a) => a.startsWith('-') && a.includes('f'));
      for (const t of rest.filter((a) => !a.startsWith('-'))) {
        try {
          vfs = removeNode(vfs, normalizePath(t, cwd), rec);
        } catch (err) {
          if (!force) outLines.push(err instanceof Error ? err.message : String(err));
        }
      }
      break;
    }

    case 'cp':
    case 'mv': {
      const targets = rest.filter((a) => !a.startsWith('-'));
      if (targets.length < 2) {
        outLines.push(`${cmd}: falta operando de destino`);
      } else {
        try {
          vfs = copyOrMoveNode(
            vfs,
            normalizePath(targets[0], cwd),
            normalizePath(targets[1], cwd),
            cmd === 'mv',
          );
        } catch (err) {
          outLines.push(err instanceof Error ? err.message : String(err));
        }
      }
      break;
    }

    case 'tree': {
      const target = normalizePath(rest[0] || '.', cwd);
      outLines.push(treeFormat(vfs, target));
      break;
    }

    case 'find': {
      const pathArg = rest[0] && !rest[0].startsWith('-') ? rest[0] : '.';
      const nameIdx = rest.indexOf('-name');
      const pattern = nameIdx >= 0 ? rest[nameIdx + 1] : undefined;
      outLines.push(...findNodes(vfs, normalizePath(pathArg, cwd), pattern));
      break;
    }

    case 'grep': {
      const ci = rest.some((a) => a.startsWith('-') && a.includes('i'));
      const showNum = rest.some((a) => a.startsWith('-') && a.includes('n'));
      const nonFlags = rest.filter((a) => !a.startsWith('-'));
      const query = nonFlags[0] || '';
      const fileArg = nonFlags[1];
      const text = fileArg ? readFile(vfs, normalizePath(fileArg, cwd)) : stdin;
      if (text === null) {
        outLines.push(`grep: ${fileArg}: Arquivo não encontrado`);
      } else if (query) {
        const q = ci ? query.toLowerCase() : query;
        text.split('\n').forEach((line, idx) => {
          const hay = ci ? line.toLowerCase() : line;
          if (hay.includes(q)) {
            outLines.push(showNum ? `${idx + 1}:${line}` : line);
          }
        });
      }
      break;
    }

    case 'echo':
      outLines.push(rest.join(' '));
      break;

    case 'dpkg': {
      const query = rest.find((a) => !a.startsWith('-'))?.toLowerCase() || '';
      const matches = ISO_DATA.packages.filter((p) =>
        query ? p.name.toLowerCase().includes(query) : true,
      );
      outLines.push(`Total ISO + Extras encontrados: ${matches.length}`);
      for (const p of matches.slice(0, 40)) {
        outLines.push(`ii  ${p.name.padEnd(36)} ${p.version}`);
      }
      if (matches.length > 40) {
        outLines.push(`... e mais ${matches.length - 40} pacotes (use 'dpkg -l <filtro>' para filtrar)`);
      }
      break;
    }

    case 'apt':
    case 'apt-get': {
      const sub = rest[0] || 'help';
      const target = rest[1] || '';
      if (sub === 'update') {
        outLines.push(
          `Atingido:1 http://archive.ubuntu.com/ubuntu resolute InRelease`,
          `Lendo listas de pacotes... Pronto (${ISO_DATA.totalPackages} pacotes da ISO carregados)`,
        );
      } else if (sub === 'search' || sub === 'list') {
        const q = target.toLowerCase();
        const hits = ISO_DATA.packages.filter((p) =>
          q ? p.name.toLowerCase().includes(q) : true,
        );
        for (const p of hits.slice(0, 30)) {
          outLines.push(`${p.name}/resolute ${p.version} [instalado na ISO]`);
        }
        if (hits.length === 0) outLines.push('Nenhum pacote encontrado.');
      } else if (sub === 'show') {
        const found = ISO_DATA.packages.find((p) => p.name.toLowerCase() === target.toLowerCase());
        if (!found) {
          outLines.push(`E: Impossível encontrar o pacote ${target}`);
        } else {
          outLines.push(
            `Package: ${found.name}`,
            `Version: ${found.version}`,
            `Priority: standard`,
            `APT-Sources: Ubuntu 26.04.1 LTS Resolute Raccoon ISO`,
            `Description: Pacote extraído do manifesto oficial ${ISO_DATA.sourceIso}.`,
          );
        }
      } else if (sub === 'install') {
        const canonical = ['vscode', 'visual-studio-code'].includes(target.toLowerCase()) ? 'code' : target;
        if (!canonical) {
          outLines.push('Uso: apt install <pacote>');
        } else {
          const alreadyIso = ISO_DATA.packages.some((p) => p.name === canonical);
          if (alreadyIso || installedExtra.includes(canonical)) {
            outLines.push(`${canonical} já está na versão mais nova.`);
          } else {
            installedExtra = [...installedExtra, canonical];
            outLines.push(
              `Lendo listas de pacotes... Pronto`,
              `Desempacotando ${canonical} (26.04-mobile1)...`,
              `Configurando ${canonical}... Pronto!`,
            );
            if (canonical === 'code') {
              outLines.push(
                `Visual Studio Code instalado! Abra pelo ícone na Área de Trabalho, Dock ou digitando 'code' no Terminal.`,
              );
            }
          }
        }
      } else if (sub === 'remove') {
        const clean = target.toLowerCase();
        if (!target) {
          outLines.push('Uso: apt remove <pacote>');
        } else {
          if (['code', 'vscode', 'visual-studio-code'].includes(clean)) {
            installedExtra = installedExtra.filter((p) => p !== 'code' && p !== 'vscode');
            outLines.push(`Removido Visual Studio Code (code) do ambiente local.`);
          } else {
            installedExtra = installedExtra.filter((p) => p !== target);
            outLines.push(`Removido ${target} do ambiente local.`);
          }
        }
      } else {
        outLines.push('Comandos apt: update | search <nome> | show <nome> | install <nome> | remove <nome>');
      }
      break;
    }

    case 'python3':
    case 'python': {
      if (rest[0] === '--real' && rest[1]) {
        const abs = normalizePath(rest[1], cwd);
        const src = readFile(vfs, abs);
        if (src === null) {
          outLines.push(`python3: can't open file '${rest[1]}': [Errno 2] No such file or directory`);
        } else {
          effects.push({
            type: 'runRemoteCode',
            filePath: abs,
            languageId: 'python',
            commandLabel: `python3 ${rest[1]}`,
          });
          outLines.push(`Executando ${rest[1]} no CPython Linux real...`);
        }
      } else if (rest[0] === '-c' && rest[1]) {
        const res = runPython(rest.slice(1).join(' '));
        if (res.output) outLines.push(res.output);
      } else if (rest[0]) {
        const src = readFile(vfs, normalizePath(rest[0], cwd));
        if (src === null) {
          outLines.push(`python3: can't open file '${rest[0]}': [Errno 2] No such file or directory`);
        } else {
          const res = runPython(src);
          if (res.output) outLines.push(res.output);
        }
      } else {
        effects.push({ type: 'startRepl', lang: 'python' });
        outLines.push(`Python ${ISO_DATA.pythonVersion} (Ubuntu 26.04 Mobile REPL) — digite 'exit()' para sair.`);
      }
      break;
    }

    case 'sqlite3': {
      const fileArg = rest.find((a) => !a.startsWith('-'));
      if (!fileArg) {
        outLines.push('SQLite 3.46 (Ubuntu Mobile) — uso: sqlite3 Projetos/consulta.sql');
      } else {
        const abs = normalizePath(fileArg, cwd);
        const sql = readFile(vfs, abs);
        if (sql === null) {
          outLines.push(`sqlite3: arquivo '${fileArg}' não encontrado`);
        } else {
          const res = runSqlLocal(sql);
          if (res.needsRemote) {
            effects.push({
              type: 'runRemoteCode',
              filePath: abs,
              languageId: 'sql',
              commandLabel: `sqlite3 ${fileArg}`,
            });
            outLines.push(`Executando ${fileArg} no SQLite 3.46 real...`);
          } else if (res.output) {
            outLines.push(res.output);
          }
        }
      }
      break;
    }

    case 'gcc':
    case 'clang':
    case 'g++':
    case 'javac':
    case 'java':
    case 'rustc':
    case 'go':
    case 'php':
    case 'ruby':
    case 'lua':
    case 'swift':
    case 'zig':
    case 'perl':
    case 'mcs':
    case 'dotnet':
    case 'ts-node': {
      const cliLangMap: Record<string, string> = {
        gcc: 'c',
        clang: 'c',
        'g++': 'cpp',
        javac: 'java',
        java: 'java',
        rustc: 'rust',
        go: 'go',
        php: 'php',
        ruby: 'ruby',
        lua: 'lua',
        swift: 'swift',
        zig: 'zig',
        perl: 'perl',
        mcs: 'csharp',
        dotnet: 'csharp',
        'ts-node': 'typescript',
      };
      const fileArg = rest.find(
        (a) => !a.startsWith('-') && a !== 'run' && a !== 'build' && a !== 'exec',
      );
      if (!fileArg) {
        outLines.push(`Uso: ${cmd} <arquivo> (ex: ${cmd === 'g++' ? 'g++ Projetos/main.cpp' : `${cmd} Projetos/arquivo`})`);
      } else {
        const abs = normalizePath(fileArg, cwd);
        const src = readFile(vfs, abs);
        if (src === null) {
          outLines.push(`${cmd}: error: '${fileArg}': Arquivo ou diretório inexistente`);
        } else {
          effects.push({
            type: 'runRemoteCode',
            filePath: abs,
            languageId: cliLangMap[cmd],
            commandLabel: `${cmd} ${fileArg}`,
          });
          outLines.push(`Compilando/executando ${fileArg} (${cmd})...`);
        }
      }
      break;
    }

    case 'node': {
      if (rest[0] === '-e' && rest[1]) {
        const res = runJavaScript(rest.slice(1).join(' '));
        if (res.output) outLines.push(res.output);
      } else if (rest[0]) {
        const src = readFile(vfs, normalizePath(rest[0], cwd));
        if (src === null) {
          outLines.push(`node: Cannot find module '${normalizePath(rest[0], cwd)}'`);
        } else {
          const res = runJavaScript(src);
          if (res.output) outLines.push(res.output);
        }
      } else {
        effects.push({ type: 'startRepl', lang: 'node' });
        outLines.push('Welcome to Node.js Ubuntu Mobile REPL — digite ".exit" ou "exit" para sair.');
      }
      break;
    }

    case 'sh':
    case 'bash': {
      if (!rest[0]) {
        outLines.push(`GNU bash, version ${ISO_DATA.bashVersion}`);
      } else {
        const script = readFile(vfs, normalizePath(rest[0], cwd));
        if (script === null) {
          outLines.push(`bash: ${rest[0]}: Arquivo inexistente`);
        } else {
          for (const scriptLine of script.split(/\r?\n/)) {
            const t = scriptLine.trim();
            if (!t || t.startsWith('#')) continue;
            const res = runSingleCommand(
              t,
              '',
              { ...state, vfs, cwd, installedExtra },
              effects,
              depth + 1,
            );
            vfs = res.vfs;
            cwd = res.cwd;
            installedExtra = res.installedExtra;
            if (res.output) outLines.push(res.output);
          }
        }
      }
      break;
    }

    case 'code': {
      const target = rest[0] ? normalizePath(rest[0], cwd) : undefined;
      const hasVsCode = installedExtra.includes('code') || installedExtra.includes('vscode');
      if (hasVsCode) {
        effects.push({ type: 'openApp', appId: 'vscode', filePath: target });
        outLines.push(`Abrindo Visual Studio Code${target ? ` em ${target}` : ''}...`);
      } else {
        effects.push({ type: 'openApp', appId: 'editor', filePath: target });
        outLines.push(
          `VS Code ainda não está instalado. Abrindo Editor GNOME... (Instale com 'apt install code' ou pela Central Ubuntu)`,
        );
      }
      break;
    }

    case 'gedit': {
      const target = rest[0] ? normalizePath(rest[0], cwd) : undefined;
      effects.push({ type: 'openApp', appId: 'editor', filePath: target });
      outLines.push(`Abrindo Editor de Código${target ? ` em ${target}` : ''}...`);
      break;
    }

    case 'nautilus':
    case 'files': {
      const target = rest[0] ? normalizePath(rest[0], cwd) : cwd;
      effects.push({ type: 'openApp', appId: 'files', filePath: target });
      outLines.push(`Abrindo Arquivos em ${target}...`);
      break;
    }

    case 'chromium':
    case 'chrome':
    case 'brave':
    case 'browser':
    case 'firefox': {
      const rawArg = rest[0];
      const target = rawArg
        ? /^https?:\/\//i.test(rawArg) || rawArg === 'about:home' || rawArg.startsWith('file://')
          ? rawArg
          : normalizePath(rawArg, cwd)
        : undefined;
      effects.push({ type: 'openApp', appId: 'firefox', filePath: target });
      outLines.push(`Abrindo Chromium Ubuntu${target ? ` em ${target}` : ''}...`);
      break;
    }

    case 'snap': {
      const sub = (rest[0] || 'find').toLowerCase();
      if (sub === 'find' || sub === 'list') {
        const q = (rest[1] || '').toLowerCase();
        const matches = APP_STORE_CATALOG.filter(
          (a) => !q || a.slug.includes(q) || a.name.toLowerCase().includes(q),
        );
        if (matches.length === 0) {
          outLines.push(`Nenhum app encontrado para '${q}'. Use: install-app <Nome> <URL>`);
        } else {
          outLines.push(`Apps disponíveis (${matches.length}) — instale com 'snap install <slug>':`);
          matches.slice(0, 20).forEach((m) => {
            outLines.push(`  ${m.slug.padEnd(15)} ${m.name.padEnd(16)} (${m.target})`);
          });
        }
      } else if (sub === 'install' && rest[1]) {
        const spec = findCatalogApp(rest[1]);
        if (spec) {
          effects.push({
            type: 'installCustomApp',
            name: spec.name,
            target: spec.target,
            description: spec.description,
            category: spec.category,
            emoji: spec.emoji,
            color: spec.color,
            openMode: spec.openMode || 'native',
          });
          outLines.push(`snap: instalando ${spec.name} (${spec.target}) no Desktop Ubuntu...`);
        } else {
          const url = normalizeAppUrl(rest[1]);
          const hostName = url.replace(/^https?:\/\//i, '').split('/')[0] || rest[1];
          effects.push({
            type: 'installCustomApp',
            name: hostName,
            target: url,
            description: url,
            category: 'tools',
            emoji: '🌐',
            color: 'linear-gradient(135deg, #2563EB, #06B6D4)',
            openMode: 'native',
          });
          outLines.push(`snap: instalando '${hostName}' (${url}) no Desktop Ubuntu...`);
        }
      } else if (sub === 'remove' && rest[1]) {
        effects.push({ type: 'uninstallCustomApp', idOrName: rest.slice(1).join(' ') });
        outLines.push(`snap: removendo '${rest.slice(1).join(' ')}'...`);
      } else {
        outLines.push('uso: snap find [busca] | snap install <slug|url> | snap remove <nome>');
      }
      break;
    }

    case 'install-app': {
      const appName = rest[0];
      const rawUrl = rest[1];
      if (!appName || !rawUrl) {
        outLines.push('uso: install-app <Nome> <URL> (ex: install-app YouTube https://m.youtube.com)');
      } else {
        const target = normalizeAppUrl(rawUrl);
        effects.push({
          type: 'installCustomApp',
          name: appName,
          target,
          description: target,
          category: 'tools',
          emoji: '🚀',
          color: 'linear-gradient(135deg, #2563EB, #06B6D4)',
          openMode: 'native',
        });
        outLines.push(`App '${appName}' (${target}) instalado na Área de Trabalho!`);
      }
      break;
    }

    case 'ubiquity':
    case 'ubuntu-installer':
      effects.push({ type: 'openApp', appId: 'installer' });
      outLines.push('Abrindo Assistente de Instalação do Ubuntu 26.04.1 LTS...');
      break;

    case 'git': {
      const gRes = runGitCommand(rest, vfs, cwd, state.userName);
      vfs = gRes.vfs;
      if (gRes.output) outLines.push(gRes.output);
      if (gRes.cloneUrl && gRes.cloneDir) {
        effects.push({ type: 'gitClone', url: gRes.cloneUrl, destDir: gRes.cloneDir });
      }
      break;
    }

    case 'curl': {
      const url = rest.find((a) => !a.startsWith('-'));
      if (!url) {
        outLines.push('uso: curl <url> (ex: curl https://api.github.com)');
      } else {
        effects.push({ type: 'httpCurl', url });
        outLines.push(`Fazendo requisição HTTP GET para ${url}...`);
      }
      break;
    }

    case 'ssh': {
      const target = rest.find((a) => !a.startsWith('-'));
      effects.push({ type: 'openApp', appId: 'ssh', filePath: target });
      outLines.push(`Abrindo Cliente SSH Remoto${target ? ` para ${target}` : ''}...`);
      break;
    }

    case 'libreoffice':
    case 'docs': {
      const target = rest[0] ? normalizePath(rest[0], cwd) : undefined;
      effects.push({ type: 'openApp', appId: 'docs', filePath: target });
      outLines.push('Abrindo LibreOffice Docs (Writer & Calc)...');
      break;
    }

    case 'eog':
    case 'gallery': {
      const target = rest[0] ? normalizePath(rest[0], cwd) : undefined;
      effects.push({ type: 'openApp', appId: 'gallery', filePath: target });
      outLines.push('Abrindo Galeria & Visualizador de Mídia/PDF...');
      break;
    }

    case 'zip': {
      const nonFlags = rest.filter((a) => !a.startsWith('-'));
      if (nonFlags.length < 2) {
        outLines.push('uso: zip <arquivo.zip> <pasta_ou_arquivo>');
      } else {
        try {
          const outZip = normalizePath(nonFlags[0].endsWith('.zip') ? nonFlags[0] : `${nonFlags[0]}.zip`, cwd);
          const target = normalizePath(nonFlags[1], cwd);
          const zRes = zipVfsPath(vfs, target, outZip);
          vfs = zRes.vfs;
          outLines.push(`zip: criado ${outZip} (${zRes.fileCount} arquivos, ${zRes.bytes} bytes)`);
        } catch (err) {
          outLines.push(err instanceof Error ? err.message : String(err));
        }
      }
      break;
    }

    case 'unzip': {
      const zipArg = rest.find((a) => !a.startsWith('-'));
      if (!zipArg) {
        outLines.push('uso: unzip <arquivo.zip> [pasta_destino]');
      } else {
        const zipPath = normalizePath(zipArg, cwd);
        if (readFile(vfs, zipPath) === null) {
          outLines.push(`unzip: arquivo não encontrado: ${zipArg}`);
        } else {
          const destArg = rest.filter((a) => !a.startsWith('-'))[1];
          const destDir = destArg ? normalizePath(destArg, cwd) : cwd;
          effects.push({ type: 'unzipFile', zipPath, destDir });
          outLines.push(`Extraindo ${zipPath} em ${destDir}...`);
        }
      }
      break;
    }

    case 'postman':
    case 'rest':
      effects.push({ type: 'openApp', appId: 'rest' });
      outLines.push('Abrindo API Client (REST)...');
      break;

    case 'paint':
      effects.push({ type: 'openApp', appId: 'paint' });
      outLines.push('Abrindo Estúdio de Pintura...');
      break;

    case 'media':
    case 'vlc': {
      const target = rest[0] ? normalizePath(rest[0], cwd) : undefined;
      effects.push({ type: 'openApp', appId: 'media', filePath: target });
      outLines.push('Abrindo Player de Mídia...');
      break;
    }

    case 'remotepc':
      effects.push({ type: 'openApp', appId: 'remote' });
      outLines.push('Abrindo Controlador de Notebook Remoto...');
      break;

    case 'htop':
      effects.push({ type: 'openApp', appId: 'monitor' });
      outLines.push('Abrindo Monitor do Sistema (htop)...');
      break;

    case 'systemd-ui':
    case 'services':
      effects.push({ type: 'openApp', appId: 'systemd' });
      outLines.push('Abrindo Serviços & Firewall (systemd/ufw)...');
      break;

    case 'clock':
    case 'gnome-clocks':
      effects.push({ type: 'openApp', appId: 'clock' });
      outLines.push('Abrindo Relógio GNOME...');
      break;

    case 'weather':
    case 'clima':
      effects.push({ type: 'openApp', appId: 'weather' });
      outLines.push('Abrindo Clima Ubuntu...');
      break;

    case 'camera':
    case 'cheese':
      effects.push({ type: 'openApp', appId: 'camera' });
      outLines.push('Abrindo Câmera & Gravador de Voz...');
      break;

    case 'devtools':
      effects.push({ type: 'openApp', appId: 'devtools' });
      outLines.push('Abrindo DevTools Linux...');
      break;

    case 'vault':
    case 'passwords':
      effects.push({ type: 'openApp', appId: 'vault' });
      outLines.push('Abrindo Cofre de Senhas AES-256...');
      break;

    case 'tasks':
    case 'todo':
      effects.push({ type: 'openApp', appId: 'tasks' });
      outLines.push('Abrindo Tarefas & Agenda...');
      break;

    case 'sqlstudio':
      effects.push({ type: 'openApp', appId: 'sqlstudio' });
      outLines.push('Abrindo SQLite Studio Visual...');
      break;

    case 'qr':
    case 'converter':
      effects.push({ type: 'openApp', appId: 'converter' });
      outLines.push('Abrindo Leitor QR & Conversor...');
      break;

    case 'nano': {
      const target = rest[0] ? normalizePath(rest[0], cwd) : normalizePath('novo.txt', cwd);
      effects.push({ type: 'openNano', filePath: target });
      outLines.push(`Abrindo GNU nano em ${target}...`);
      break;
    }

    case 'docker':
      outLines.push(runDockerCommand(rest));
      break;

    case 'ai': {
      const promptText = rest.join(' ').trim() || undefined;
      effects.push({ type: 'openApp', appId: 'ai', filePath: promptText });
      outLines.push('Abrindo IA Ubuntu...');
      break;
    }

    case 'nettools':
      effects.push({ type: 'openApp', appId: 'nettools' });
      outLines.push('Abrindo NetTools...');
      break;

    case 'games':
      effects.push({ type: 'openApp', appId: 'games' });
      outLines.push('Abrindo Jogos Ubuntu...');
      break;

    case 'sudo': {
      if (rest.length === 0) {
        outLines.push('uso: sudo <comando> (ex: sudo apt install htop, sudo ufw status)');
      } else if (rest[0] === '-i' || rest[0] === '-s') {
        appendJournal('sudo', `${state.userName} : TTY=pts/0 ; PWD=${cwd} ; USER=root ; COMMAND=/bin/bash`);
        outLines.push(`Sessão administrativa validada para '${state.userName}' (use 'sudo <comando>' diretamente).`);
      } else {
        const subLine = rest.join(' ');
        appendJournal('sudo', `${state.userName} : TTY=pts/0 ; PWD=${cwd} ; USER=root ; COMMAND=${subLine}`);
        const subRes = runSingleCommand(subLine, stdin, { ...state, vfs, cwd, installedExtra }, effects, depth + 1);
        vfs = subRes.vfs;
        cwd = subRes.cwd;
        installedExtra = subRes.installedExtra;
        if (subRes.output) outLines.push(subRes.output);
      }
      break;
    }

    case 'su':
      outLines.push(`su: sessão atual continua como '${state.userName}'. Para elevar comandos individuais use: sudo <comando>`);
      break;

    case 'chmod': {
      const modeArg = rest[0];
      const fileArg = rest[1];
      if (!modeArg || !fileArg) {
        outLines.push('uso: chmod <modo|755|+x> <arquivo_ou_pasta>');
      } else {
        try {
          const target = normalizePath(fileArg, cwd);
          vfs = chmodNode(vfs, target, modeArg);
          const updated = getNode(vfs, target);
          outLines.push(`Permissões de '${target}' alteradas para ${updated?.permissions || modeArg}.`);
        } catch (err) {
          outLines.push(err instanceof Error ? err.message : String(err));
        }
      }
      break;
    }

    case 'chown': {
      const ownerArg = rest[0];
      const fileArg = rest[1];
      if (!ownerArg || !fileArg) {
        outLines.push('uso: chown <usuario> <arquivo_ou_pasta>');
      } else {
        try {
          const target = normalizePath(fileArg, cwd);
          vfs = chownNode(vfs, target, ownerArg);
          outLines.push(`Proprietário de '${target}' alterado para ${ownerArg.split(':')[0]}.`);
        } catch (err) {
          outLines.push(err instanceof Error ? err.message : String(err));
        }
      }
      break;
    }

    case 'useradd': {
      const newUser = rest.find((a) => !a.startsWith('-'));
      if (!newUser || !/^[a-z_][a-z0-9_-]*$/i.test(newUser)) {
        outLines.push('uso: useradd <nome_usuario>');
      } else {
        const passwd = readFile(vfs, '/etc/passwd') || '';
        if (passwd.split('\n').some((l) => l.startsWith(`${newUser}:`))) {
          outLines.push(`useradd: usuário '${newUser}' já existe.`);
        } else {
          const uid = 1001 + passwd.split('\n').filter(Boolean).length;
          vfs = mkdir(vfs, `/home/${newUser}`, true);
          vfs = chownNode(vfs, `/home/${newUser}`, newUser);
          vfs = writeFile(
            vfs,
            '/etc/passwd',
            `${newUser}:x:${uid}:${uid}:${newUser}:/home/${newUser}:/bin/bash\n`,
            true,
          );
          appendJournal('useradd', `new user: name=${newUser}, UID=${uid}, home=/home/${newUser}`);
          outLines.push(`Usuário '${newUser}' criado (UID ${uid}, pasta /home/${newUser}).`);
        }
      }
      break;
    }

    case 'du': {
      const flags = rest.filter((a) => a.startsWith('-')).join('');
      const summaryOnly = flags.includes('s');
      const human = flags.includes('h');
      const targetArg = rest.find((a) => !a.startsWith('-')) || '.';
      const target = normalizePath(targetArg, cwd);
      const node = getNode(vfs, target);
      if (!node) {
        outLines.push(`du: impossível acessar '${targetArg}': Arquivo ou diretório inexistente`);
      } else {
        const fmtSize = (b: number) =>
          human
            ? b >= 1024 * 1024
              ? `${(b / (1024 * 1024)).toFixed(1)}M`
              : `${Math.max(1, Math.ceil(b / 1024))}K`
            : `${Math.max(1, Math.ceil(b / 1024))}`;
        if (summaryOnly || node.type === 'file') {
          outLines.push(`${fmtSize(getNodeSizeBytes(vfs, target))}\t${target}`);
        } else {
          for (const child of listDir(vfs, target)) {
            const cPath = target === '/' ? `/${child.name}` : `${target}/${child.name}`;
            outLines.push(`${fmtSize(getNodeSizeBytes(vfs, cPath))}\t${cPath}`);
          }
          outLines.push(`${fmtSize(getNodeSizeBytes(vfs, target))}\t${target}`);
        }
      }
      break;
    }

    case 'which': {
      const targetCmd = rest[0];
      if (!targetCmd) {
        outLines.push('uso: which <comando>');
      } else {
        const binSet = new Set(['bash', 'sh', 'ls', 'cd', 'pwd', 'cat', 'mkdir', 'rm', 'cp', 'mv', 'chmod', 'chown', 'grep', 'echo']);
        const usrBinSet = new Set([
          'python3', 'node', 'ts-node', 'gcc', 'g++', 'rustc', 'go', 'javac', 'java',
          'php', 'ruby', 'lua', 'swift', 'zig', 'perl', 'sqlite3', 'git', 'curl',
          'zip', 'unzip', 'apt', 'dpkg', 'sudo', 'systemctl', 'journalctl', 'ufw',
          'crontab', 'base64', 'sort', 'uniq', 'rev', 'sed', 'du', 'which', 'code', 'firefox',
        ]);
        if (binSet.has(targetCmd)) outLines.push(`/bin/${targetCmd}`);
        else if (usrBinSet.has(targetCmd)) outLines.push(`/usr/bin/${targetCmd}`);
        else outLines.push(`${targetCmd} not found`);
      }
      break;
    }

    case 'base64':
    case 'sort':
    case 'uniq':
    case 'rev':
    case 'sed': {
      const readPipeOrFile = (fileArg?: string): { ok: true; text: string } | { ok: false; err: string } => {
        if (fileArg) {
          const abs = normalizePath(fileArg, cwd);
          const content = readFile(vfs, abs);
          if (content === null) return { ok: false, err: `${cmd}: ${fileArg}: Arquivo não encontrado` };
          return { ok: true, text: content };
        }
        return { ok: true, text: stdin };
      };

      if (cmd === 'base64') {
        const decode = rest.includes('-d') || rest.includes('--decode');
        const fileArg = rest.find((a) => !a.startsWith('-'));
        const src = readPipeOrFile(fileArg);
        if (!src.ok) {
          outLines.push(src.err);
        } else {
          try {
            if (decode) {
              const bin = atob(src.text.trim());
              const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
              outLines.push(new TextDecoder().decode(bytes));
            } else {
              const bytes = new TextEncoder().encode(src.text);
              let bin = '';
              bytes.forEach((b) => { bin += String.fromCharCode(b); });
              outLines.push(btoa(bin));
            }
          } catch {
            outLines.push('base64: entrada inválida');
          }
        }
      } else if (cmd === 'sort') {
        const reverse = rest.includes('-r');
        const fileArg = rest.find((a) => !a.startsWith('-'));
        const src = readPipeOrFile(fileArg);
        if (!src.ok) outLines.push(src.err);
        else {
          const lines = src.text.replace(/\n$/, '').split('\n').filter((l, _i, arr) => !(arr.length === 1 && l === ''));
          lines.sort((a, b) => (reverse ? b.localeCompare(a) : a.localeCompare(b)));
          outLines.push(...lines);
        }
      } else if (cmd === 'uniq') {
        const fileArg = rest.find((a) => !a.startsWith('-'));
        const src = readPipeOrFile(fileArg);
        if (!src.ok) outLines.push(src.err);
        else {
          const lines = src.text.replace(/\n$/, '').split('\n');
          const dedup: string[] = [];
          for (const l of lines) {
            if (dedup.length === 0 || dedup[dedup.length - 1] !== l) dedup.push(l);
          }
          outLines.push(...dedup);
        }
      } else if (cmd === 'rev') {
        const fileArg = rest.find((a) => !a.startsWith('-'));
        const src = readPipeOrFile(fileArg);
        if (!src.ok) outLines.push(src.err);
        else {
          src.text.replace(/\n$/, '').split('\n').forEach((l) => outLines.push(l.split('').reverse().join('')));
        }
      } else {
        const expr = rest[0] || '';
        const fileArg = rest[1];
        const m = expr.match(/^s(.)(.*?)\1(.*?)\1([gi]*)$/);
        if (!m) {
          outLines.push("uso: sed 's/busca/substituicao/g' [arquivo]");
        } else {
          const src = readPipeOrFile(fileArg);
          if (!src.ok) outLines.push(src.err);
          else {
            try {
              const rx = new RegExp(m[2], m[4]);
              outLines.push(src.text.replace(rx, m[3]));
            } catch {
              outLines.push('sed: expressão regular inválida');
            }
          }
        }
      }
      break;
    }

    case 'systemctl':
      outLines.push(runSystemctl(rest));
      break;

    case 'journalctl':
      outLines.push(runJournalctl(rest));
      break;

    case 'ufw':
      outLines.push(runUfw(rest));
      break;

    case 'crontab':
      outLines.push(runCrontab(rest));
      break;

    case 'dmesg':
      outLines.push(getDmesgOutput(state.uptimeSec));
      break;

    case 'trash': {
      const sub = (rest[0] || 'list').toLowerCase();
      try {
        if (sub === 'list') {
          const items = listTrash(vfs);
          if (items.length === 0) outLines.push('Lixeira vazia.');
          else items.forEach((t) => outLines.push(`${t.trashName}  (origem: ${t.originalPath})`));
        } else if (sub === 'empty') {
          vfs = emptyTrash(vfs);
          outLines.push('Lixeira esvaziada permanentemente.');
        } else if (sub === 'restore' && rest[1]) {
          const r = restoreFromTrash(vfs, rest[1]);
          vfs = r.vfs;
          outLines.push(`Restaurado para: ${r.restoredPath}`);
        } else {
          const target = normalizePath(rest[0], cwd);
          const m = moveToTrash(vfs, target);
          vfs = m.vfs;
          outLines.push(`Movido para a Lixeira: ${m.record.originalPath}`);
        }
      } catch (err) {
        outLines.push(err instanceof Error ? err.message : String(err));
      }
      break;
    }

    case 'reboot':
    case 'poweroff':
      effects.push({ type: 'reboot' });
      break;

    default:
      outLines.push(`bash: ${cmd}: comando não encontrado (digite 'help')`);
      break;
  }

  return {
    output: outLines.join('\n'),
    vfs,
    cwd,
    installedExtra,
  };
}

export function executeShellLine(
  rawLine: string,
  state: ShellContext,
): ShellResult {
  const line = rawLine.trim();
  let curVfs = state.vfs;
  let curCwd = state.cwd;
  let curExtra = state.installedExtra;
  const effects: ShellSideEffect[] = [];
  const allOutputs: string[] = [];

  if (!line) {
    return { output: '', vfs: curVfs, cwd: curCwd, installedExtra: curExtra, effects };
  }

  const chains = splitTopLevel(line, '&&');

  for (const chain of chains) {
    // Verifica redirecionamento >> ou >
    let cmdExpr = chain;
    let redirectPath: string | null = null;
    let appendMode = false;

    const appendMatch = chain.match(/^(.*?)\s*>>\s*([^\s]+)$/);
    const overwriteMatch = !appendMatch ? chain.match(/^(.*?)\s*>\s*([^\s]+)$/) : null;
    if (appendMatch) {
      cmdExpr = appendMatch[1];
      redirectPath = appendMatch[2];
      appendMode = true;
    } else if (overwriteMatch) {
      cmdExpr = overwriteMatch[1];
      redirectPath = overwriteMatch[2];
      appendMode = false;
    }

    const stages = splitTopLevel(cmdExpr, '|');
    let pipeBuffer = '';
    for (const stage of stages) {
      const res = runSingleCommand(
        stage,
        pipeBuffer,
        { ...state, vfs: curVfs, cwd: curCwd, installedExtra: curExtra },
        effects,
        0,
      );
      curVfs = res.vfs;
      curCwd = res.cwd;
      curExtra = res.installedExtra;
      pipeBuffer = res.output;
    }

    if (redirectPath) {
      try {
        curVfs = writeFile(
          curVfs,
          normalizePath(redirectPath, curCwd),
          pipeBuffer ? pipeBuffer + '\n' : '',
          appendMode,
        );
      } catch (err) {
        allOutputs.push(err instanceof Error ? err.message : String(err));
      }
    } else if (pipeBuffer) {
      allOutputs.push(pipeBuffer);
    }
  }

  return {
    output: allOutputs.join('\n'),
    vfs: curVfs,
    cwd: curCwd,
    installedExtra: curExtra,
    effects,
  };
}

export function getAutocompleteSuggestions(
  partial: string,
  vfs: VfsNode,
  cwd: string,
): string[] {
  const tokens = partial.split(/\s+/);
  const last = tokens[tokens.length - 1] || '';
  if (tokens.length <= 1 && !last.includes('/') && !last.startsWith('.')) {
    const builtins = [
      'ls', 'cd', 'pwd', 'cat', 'mkdir', 'touch', 'rm', 'cp', 'mv', 'du', 'tree',
      'find', 'grep', 'echo', 'uname', 'lsb_release', 'neofetch', 'dpkg',
      'apt', 'sudo', 'su', 'chmod', 'chown', 'useradd', 'which', 'base64', 'sort', 'uniq', 'rev', 'sed',
      'systemctl', 'journalctl', 'ufw', 'crontab', 'dmesg', 'trash', 'htop',
      'python3', 'node', 'ts-node', 'gcc', 'g++', 'rustc', 'go',
      'javac', 'java', 'php', 'ruby', 'lua', 'swift', 'zig', 'perl',
      'sqlite3', 'bash', 'langs', 'git', 'zip', 'unzip', 'curl', 'ssh', 'remotepc',
      'firefox', 'chromium', 'chrome', 'brave', 'browser', 'snap', 'install-app', 'nano',
      'docs', 'gallery', 'media', 'paint', 'rest', 'services', 'clock', 'weather', 'camera', 'devtools',
      'vault', 'tasks', 'sqlstudio', 'qr', 'converter', 'docker', 'ai', 'nettools', 'games',
      'code', 'nautilus', 'ubuntu-installer', 'clear', 'help', 'reboot',
    ];
    return builtins.filter((b) => b.startsWith(last));
  }

  const slashIdx = last.lastIndexOf('/');
  const dirPart = slashIdx >= 0 ? last.slice(0, slashIdx + 1) : '';
  const namePrefix = slashIdx >= 0 ? last.slice(slashIdx + 1) : last;
  const searchDir = normalizePath(dirPart || '.', cwd);

  return listDir(vfs, searchDir)
    .filter((item) => item.name.startsWith(namePrefix))
    .map((item) => `${dirPart}${item.name}${item.type === 'dir' ? '/' : ''}`);
}
