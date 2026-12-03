import { describe, expect, it } from 'vitest';
import { evaluateSheetFormula } from '../../apps/DocsApp';
import { csvToSqlScript } from '../../apps/SqlStudioApp';
import { APP_STORE_CATALOG, findCatalogApp, normalizeAppUrl } from '../appStoreCatalog';
import { parseAiAgentActions } from '../aiAgentParser';
import { colorizeTerminalLine } from '../ansiRender';
import { decodeEncryptedBackup, encodeEncryptedBackup } from '../cloudSync';
import { executeCodeUniversal, runCodeSource, runJavaScript, runPython, runSqlLocal } from '../codeRunner';
import { runDockerCommand } from '../dockerEngine';
import { computeLineDiff, jsonToCsv, jsonToYaml, yamlToJson } from '../devHelpers';
import { BACKUP_STORAGE_KEYS, exportFullSystemBackup, restoreFullSystemBackup } from '../fullBackup';
import { authenticateBiometric, getDeviceStatus, scheduleNativeNotification } from '../nativeSystem';
import { parseQuickCommand } from '../quickCommands';
import { computeAdaptiveStreamProfile } from '../remoteAdaptive';
import { parseRssXml } from '../rssParser';
import { loadTasks } from '../tasksStorage';
import { decryptVault, encryptVault, generateStrongPassword } from '../vaultCrypto';
import { exportVCard, parseVCard } from '../vcardEngine';
import { bundleLocalHtml } from '../webBundler';
import { findLanguageByPath, LANGUAGE_CATALOG } from '../remoteCompiler';
import { executeShellLine, getAutocompleteSuggestions } from '../shellEngine';
import { createZipArchive, extractZipArchive, unzipVfsFile, zipVfsPath } from '../zipEngine';
import {
  chmodNode,
  chownNode,
  createInitialVfs,
  emptyTrash,
  getNode,
  ISO_DATA,
  listDir,
  listTrash,
  moveToTrash,
  normalizePath,
  readFile,
  restoreFromTrash,
  writeFile,
} from '../vfs';

describe('Ubuntu 26.04.1 ISO reverse-engineered metadata', () => {
  it('contains authentic Ubuntu 26.04.1 Resolute Raccoon data and packages from the ISO', () => {
    expect(ISO_DATA.distroName).toBe('Ubuntu 26.04.1 LTS');
    expect(ISO_DATA.codename).toBe('Resolute Raccoon');
    expect(ISO_DATA.totalPackages).toBeGreaterThan(1500);
    expect(ISO_DATA.packages.length).toBe(ISO_DATA.totalPackages);
    expect(ISO_DATA.wallpapers.length).toBeGreaterThanOrEqual(3);
    expect(ISO_DATA.osReleaseText).toContain('26.04');
  });
});

describe('Linux VFS & Bash 5.3 shell engine', () => {
  it('supports directory navigation, pipes, and file redirection cleanly', () => {
    let vfs = createInitialVfs();
    let cwd = '/home/ubuntu';
    const ctx = {
      vfs,
      cwd,
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [],
      uptimeSec: 120,
    };

    const res1 = executeShellLine('mkdir -p projetos/teste && cd projetos/teste && pwd', ctx);
    expect(res1.cwd).toBe('/home/ubuntu/projetos/teste');
    expect(res1.output).toContain('/home/ubuntu/projetos/teste');

    const res2 = executeShellLine('echo "Ubuntu 26.04" > hello.txt && cat hello.txt', {
      ...ctx,
      vfs: res1.vfs,
      cwd: res1.cwd,
    });
    expect(res2.output).toContain('Ubuntu 26.04');
    expect(readFile(res2.vfs, '/home/ubuntu/projetos/teste/hello.txt')).toContain('Ubuntu 26.04');

    const res3 = executeShellLine('cat /etc/os-release | grep Resolute', {
      ...ctx,
      vfs: res2.vfs,
      cwd: res2.cwd,
    });
    expect(res3.output).toContain('Resolute Raccoon');
  });

  it('queries real ISO packages via dpkg and supports apt install/remove', () => {
    const vfs = createInitialVfs();
    const ctx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [],
      uptimeSec: 60,
    };

    const dpkg = executeShellLine('dpkg -l gnome-shell', ctx);
    expect(dpkg.output).toContain('gnome-shell');
    expect(dpkg.output).toContain('50.1');

    const aptInstall = executeShellLine('apt install htop', ctx);
    expect(aptInstall.installedExtra).toContain('htop');

    const aptRemove = executeShellLine('apt remove htop', {
      ...ctx,
      installedExtra: aptInstall.installedExtra,
    });
    expect(aptRemove.installedExtra).not.toContain('htop');
  });

  it('runs neofetch, python3, node, and bash scripts inside VFS', () => {
    const vfs = createInitialVfs();
    const ctx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-mobile',
      history: [],
      installedExtra: [],
      uptimeSec: 90,
    };

    const neo = executeShellLine('neofetch', ctx);
    expect(neo.output).toContain('Resolute Raccoon');
    expect(neo.output).toContain(String(ISO_DATA.squashfsInodes));
    expect(neo.output).not.toMatch(/Apple|iPhone|iOS/i);

    const py = executeShellLine('python3 ola.py', ctx);
    expect(py.output).toContain('Ubuntu 26.04 Resolute Raccoon rodando em: Ubuntu ARM64');

    const js = executeShellLine('node Projetos/app.js', ctx);
    expect(js.output).toContain('2 + 2 = 4');

    const sh = executeShellLine('bash sysinfo.sh', ctx);
    expect(sh.output).toContain('Pacotes da ISO carregados');
  });

  it('provides path normalization and tab autocomplete suggestions', () => {
    let vfs = createInitialVfs();
    vfs = writeFile(vfs, '/home/ubuntu/meu_script.sh', 'echo hi\n');
    expect(normalizePath('~/Documentos/../Imagens')).toBe('/home/ubuntu/Imagens');
    expect(listDir(vfs, '/home/ubuntu').length).toBeGreaterThan(3);
    expect(getAutocompleteSuggestions('cat meu_', vfs, '/home/ubuntu')).toContain('meu_script.sh');
  });

  it('installs and uninstalls VS Code via apt and routes code command accordingly', () => {
    const vfs = createInitialVfs();
    const baseCtx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [] as string[],
      uptimeSec: 120,
    };

    const beforeInstall = executeShellLine('code ola.py', baseCtx);
    expect(beforeInstall.effects).toContainEqual({
      type: 'openApp',
      appId: 'editor',
      filePath: '/home/ubuntu/ola.py',
    });

    const installRes = executeShellLine('apt install vscode', baseCtx);
    expect(installRes.installedExtra).toContain('code');

    const afterInstall = executeShellLine('code Projetos/app.js', {
      ...baseCtx,
      installedExtra: installRes.installedExtra,
    });
    expect(afterInstall.effects).toContainEqual({
      type: 'openApp',
      appId: 'vscode',
      filePath: '/home/ubuntu/Projetos/app.js',
    });

    const removeRes = executeShellLine('apt remove code', {
      ...baseCtx,
      installedExtra: installRes.installedExtra,
    });
    expect(removeRes.installedExtra).not.toContain('code');
  });
});

describe('Upgraded Python, JS/TS, HTML & Bash code runner', () => {
  it('executes Python conditionals, loops, functions, f-strings, math, and slices', () => {
    const src = `
import math

def fatorial(n):
    if n <= 1:
        return 1
    return n * fatorial(n - 1)

pares = [x * 2 for x in range(4) if x > 0]
soma = 0
for idx, val in enumerate(pares):
    soma += val + idx

texto = "Ubuntu"
print(f"Fatorial(5)={fatorial(5)}, Soma={soma}, Inv={texto[::-1]}, Pi={math.pi:.2f}")

c = 0
while c < 2:
    if c == 0:
        print("inicio")
    elif c == 1:
        print("fim")
    else:
        print("nunca")
    c += 1
`;
    const res = runPython(src);
    expect(res.isError).toBe(false);
    expect(res.output).toContain('Fatorial(5)=120, Soma=15, Inv=utnubU, Pi=3.14');
    expect(res.output).toContain('inicio\nfim');
  });

  it('catches Python syntax/runtime errors and guards against infinite loops', () => {
    const divZero = runPython('print(10 / 0)');
    expect(divZero.isError).toBe(true);
    expect(divZero.output).toContain('ZeroDivisionError');

    const infLoop = runPython('while True:\n    pass');
    expect(infLoop.isError).toBe(true);
    expect(infLoop.output).toContain('RuntimeError');
  });

  it('executes JavaScript, TypeScript, and renders HTML previews cleanly', () => {
    const js = runJavaScript('const info = { ok: true, n: 7 }; console.log("Res:", info);');
    expect(js.isError).toBe(false);
    expect(js.output).toContain('"ok": true');

    const tsRes = runCodeSource(
      '/home/ubuntu/demo.ts',
      'const msg: string = "TS OK";\nfunction dbl(n: number): number { return n * 2; }\nconsole.log(msg, dbl(21));',
      () => '',
    );
    expect(tsRes.isError).toBe(false);
    expect(tsRes.output).toContain('TS OK 42');

    const htmlRes = runCodeSource('/home/ubuntu/Projetos/index.html', '<h1>Hi</h1>', () => '');
    expect(htmlRes.isError).toBe(false);
    expect(htmlRes.isHtmlPreview).toBe(true);
    expect(htmlRes.htmlContent).toBe('<h1>Hi</h1>');
  });

  it('supports Python classes and interactive stdin input()', () => {
    const src = `
class Contador:
    def __init__(self, inicial):
        self.valor = int(inicial)

    def somar(self, delta):
        self.valor += delta
        return self.valor

entrada = input()
c = Contador(entrada)
print("Total:", c.somar(8))
`;
    const res = runPython(src, '34\n');
    expect(res.isError).toBe(false);
    expect(res.output).toContain('Total: 42');
  });

  it('executes local SQLite queries and formats ASCII tables', () => {
    const sql = `
CREATE TABLE devs (id INT, nome TEXT, pontos INT);
INSERT INTO devs VALUES (1, 'Ana', 90);
INSERT INTO devs VALUES (2, 'Bruno', 75);
INSERT INTO devs VALUES (3, 'Carla', 95);
SELECT id, nome, pontos FROM devs WHERE pontos >= 90 ORDER BY pontos DESC;
SELECT COUNT(*) AS qtd FROM devs;
`;
    const res = runSqlLocal(sql);
    expect(res.isError).toBe(false);
    expect(res.output).toContain('Carla');
    expect(res.output).toContain('Ana');
    expect(res.output).not.toContain('Bruno');
    expect(res.output).toContain('| qtd |');
    expect(res.output).toContain('| 3   |');
  });

  it('maps 25 languages and emits runRemoteCode CLI effects for gcc/g++/rustc/go', () => {
    expect(LANGUAGE_CATALOG.length).toBeGreaterThanOrEqual(25);
    const exts = [
      '.c', '.cpp', '.java', '.cs', '.go', '.rs', '.php', '.rb',
      '.lua', '.sql', '.swift', '.zig', '.ts', '.py', '.js', '.sh',
    ];
    for (const ext of exts) {
      expect(findLanguageByPath(`/home/ubuntu/test${ext}`)).not.toBeNull();
    }

    let vfs = createInitialVfs();
    vfs = writeFile(vfs, '/home/ubuntu/app.go', 'package main\nfunc main(){}\n');
    vfs = writeFile(vfs, '/home/ubuntu/main.rs', 'fn main(){}\n');
    vfs = writeFile(vfs, '/home/ubuntu/hello.c', 'int main(){return 0;}\n');

    const ctx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [],
      uptimeSec: 120,
    };

    const gpp = executeShellLine('g++ Projetos/main.cpp', ctx);
    expect(gpp.effects).toContainEqual({
      type: 'runRemoteCode',
      filePath: '/home/ubuntu/Projetos/main.cpp',
      languageId: 'cpp',
      commandLabel: 'g++ Projetos/main.cpp',
    });

    const gcc = executeShellLine('gcc hello.c', ctx);
    expect(gcc.effects).toContainEqual({
      type: 'runRemoteCode',
      filePath: '/home/ubuntu/hello.c',
      languageId: 'c',
      commandLabel: 'gcc hello.c',
    });

    const golang = executeShellLine('go run app.go', ctx);
    expect(golang.effects).toContainEqual({
      type: 'runRemoteCode',
      filePath: '/home/ubuntu/app.go',
      languageId: 'go',
      commandLabel: 'go app.go',
    });

    const rust = executeShellLine('rustc main.rs', ctx);
    expect(rust.effects).toContainEqual({
      type: 'runRemoteCode',
      filePath: '/home/ubuntu/main.rs',
      languageId: 'rust',
      commandLabel: 'rustc main.rs',
    });

    const langs = executeShellLine('langs', ctx);
    expect(langs.output).toContain('Rust 1.100');
    expect(langs.output).toContain('GCC 13.2 (C++)');
  });

  it('executes executeCodeUniversal in local mode for Python, JS, SQL, HTML, and Bash', async () => {
    const py = await executeCodeUniversal({
      filePath: '/home/ubuntu/test.py',
      source: 'x = input()\nprint("Echo:", x)',
      stdin: 'iPhone14',
      mode: 'local',
      runBash: () => '',
    });
    expect(py.isError).toBe(false);
    expect(py.output).toContain('Echo: iPhone14');

    const js = await executeCodeUniversal({
      filePath: '/home/ubuntu/test.js',
      source: 'console.log(6 * 7);',
      mode: 'local',
      runBash: () => '',
    });
    expect(js.output).toContain('42');

    const sql = await executeCodeUniversal({
      filePath: '/home/ubuntu/test.sql',
      source: 'CREATE TABLE t (n INT); INSERT INTO t VALUES (99); SELECT n FROM t;',
      mode: 'local',
      runBash: () => '',
    });
    expect(sql.isError).toBe(false);
    expect(sql.output).toContain('99');

    const bash = await executeCodeUniversal({
      filePath: '/home/ubuntu/test.sh',
      source: 'echo OK_BASH',
      mode: 'local',
      runBash: (s) => s,
    });
    expect(bash.isError).toBe(false);
    expect(bash.output).toContain('OK_BASH');
  });

  it('opens Firefox and Ubuntu Installer from shell and includes sample .deb package in Downloads', () => {
    const vfs = createInitialVfs();
    expect(readFile(vfs, '/home/ubuntu/Downloads/vscode_1.109_arm64.deb')).toContain('"package": "code"');

    const ctx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [],
      uptimeSec: 120,
    };

    const ffUrl = executeShellLine('firefox https://ubuntu.com', ctx);
    expect(ffUrl.effects).toContainEqual({
      type: 'openApp',
      appId: 'firefox',
      filePath: 'https://ubuntu.com',
    });

    const ffLocal = executeShellLine('firefox Projetos/index.html', ctx);
    expect(ffLocal.effects).toContainEqual({
      type: 'openApp',
      appId: 'firefox',
      filePath: '/home/ubuntu/Projetos/index.html',
    });

    const inst = executeShellLine('ubuntu-installer', ctx);
    expect(inst.effects).toContainEqual({
      type: 'openApp',
      appId: 'installer',
    });
  });

  it('supports full Git workflow, git clone effect, curl, ssh, docs, gallery, and Calc formulas', () => {
    let vfs = createInitialVfs();
    const baseCtx = {
      vfs,
      cwd: '/home/ubuntu/Projetos',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [],
      uptimeSec: 120,
    };

    const gInit = executeShellLine('git init', baseCtx);
    expect(gInit.output).toContain('Repositório Git vazio inicializado');

    vfs = writeFile(gInit.vfs, '/home/ubuntu/Projetos/novo.py', 'print(1)\n');
    const gStatus = executeShellLine('git status', { ...baseCtx, vfs });
    expect(gStatus.output).toContain('novo.py');

    const gAdd = executeShellLine('git add .', { ...baseCtx, vfs: gStatus.vfs });
    const gCommit = executeShellLine('git commit -m "Primeiro commit"', {
      ...baseCtx,
      vfs: gAdd.vfs,
    });
    expect(gCommit.output).toContain('Primeiro commit');

    vfs = writeFile(gCommit.vfs, '/home/ubuntu/Projetos/novo.py', 'print(2)\n');
    const gDiff = executeShellLine('git diff', { ...baseCtx, vfs });
    expect(gDiff.output).toContain('- print(1)');
    expect(gDiff.output).toContain('+ print(2)');

    const gBranch = executeShellLine('git branch dev', { ...baseCtx, vfs: gDiff.vfs });
    const gCheckout = executeShellLine('git checkout dev', { ...baseCtx, vfs: gBranch.vfs });
    expect(gCheckout.output).toContain("Trocado para o ramo 'dev'");

    const gLog = executeShellLine('git log', { ...baseCtx, vfs: gCheckout.vfs });
    expect(gLog.output).toContain('Primeiro commit');

    const gClone = executeShellLine('git clone https://github.com/torvalds/linux', baseCtx);
    expect(gClone.effects).toContainEqual({
      type: 'gitClone',
      url: 'https://github.com/torvalds/linux',
      destDir: '/home/ubuntu/Projetos/linux',
    });

    const curlRes = executeShellLine('curl https://ubuntu.com', baseCtx);
    expect(curlRes.effects).toContainEqual({
      type: 'httpCurl',
      url: 'https://ubuntu.com',
    });

    const sshRes = executeShellLine('ssh ubuntu@192.168.1.50', baseCtx);
    expect(sshRes.effects).toContainEqual({
      type: 'openApp',
      appId: 'ssh',
      filePath: 'ubuntu@192.168.1.50',
    });

    expect(executeShellLine('docs', baseCtx).effects).toContainEqual({
      type: 'openApp',
      appId: 'docs',
      filePath: undefined,
    });
    expect(executeShellLine('gallery', baseCtx).effects).toContainEqual({
      type: 'openApp',
      appId: 'gallery',
      filePath: undefined,
    });

    const grid = [
      ['Item', 'Valor'],
      ['A', '10'],
      ['B', '20'],
      ['C', '30'],
    ];
    expect(evaluateSheetFormula('=SUM(B2:B4)', grid)).toBe('60');
    expect(evaluateSheetFormula('=AVG(B2:B4)', grid)).toBe('20');
    expect(evaluateSheetFormula('=MIN(B2:B4)', grid)).toBe('10');
    expect(evaluateSheetFormula('=MAX(B2:B4)', grid)).toBe('30');
    expect(evaluateSheetFormula('=B2*2+10', grid)).toBe('30');
  });

  it('creates and extracts ZIP archives in VFS and dispatches new app shell commands', async () => {
    const sampleData = new TextEncoder().encode('Ubuntu 26.04 Mobile ZIP');
    const zipBytes = createZipArchive([{ path: 'hello.txt', data: sampleData }]);
    const extracted = await extractZipArchive(zipBytes);
    expect(extracted.length).toBe(1);
    expect(extracted[0].path).toBe('hello.txt');
    expect(new TextDecoder().decode(extracted[0].data)).toBe('Ubuntu 26.04 Mobile ZIP');

    let vfs = createInitialVfs();
    const zRes = zipVfsPath(vfs, '/home/ubuntu/Projetos', '/home/ubuntu/projetos.zip');
    expect(zRes.fileCount).toBeGreaterThanOrEqual(3);
    expect(readFile(zRes.vfs, '/home/ubuntu/projetos.zip')).toContain('data:application/zip;base64,');

    const uRes = await unzipVfsFile(zRes.vfs, '/home/ubuntu/projetos.zip', '/home/ubuntu/extraido');
    expect(uRes.extracted.length).toBe(zRes.fileCount);
    expect(readFile(uRes.vfs, '/home/ubuntu/extraido/Projetos/app.js')).toContain('Node.js');

    const ctx = {
      vfs: zRes.vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [],
      uptimeSec: 120,
    };

    const shellZip = executeShellLine('zip pacote.zip Documentos', ctx);
    expect(shellZip.output).toContain('zip: criado /home/ubuntu/pacote.zip');

    const shellUnzip = executeShellLine('unzip projetos.zip /home/ubuntu/out', ctx);
    expect(shellUnzip.effects).toContainEqual({
      type: 'unzipFile',
      zipPath: '/home/ubuntu/projetos.zip',
      destDir: '/home/ubuntu/out',
    });

    expect(executeShellLine('remotepc', ctx).effects).toContainEqual({ type: 'openApp', appId: 'remote' });
    expect(executeShellLine('rest', ctx).effects).toContainEqual({ type: 'openApp', appId: 'rest' });
    expect(executeShellLine('paint', ctx).effects).toContainEqual({ type: 'openApp', appId: 'paint' });
    expect(executeShellLine('media', ctx).effects).toContainEqual({
      type: 'openApp',
      appId: 'media',
      filePath: undefined,
    });
  });
});

describe('Linux permissions, Trash, systemd, UFW, journalctl and Unix utilities', () => {
  it('supports chmodNode (octal and symbolic) and chownNode on VFS nodes', () => {
    let vfs = createInitialVfs();
    vfs = writeFile(vfs, '/home/ubuntu/script.sh', 'echo ok\n');
    vfs = chmodNode(vfs, '/home/ubuntu/script.sh', '755');
    expect(getNode(vfs, '/home/ubuntu/script.sh')?.permissions).toBe('-rwxr-xr-x');

    vfs = chmodNode(vfs, '/home/ubuntu/script.sh', 'o-x');
    expect(getNode(vfs, '/home/ubuntu/script.sh')?.permissions).toBe('-rwxr-xr--');

    vfs = chownNode(vfs, '/home/ubuntu/script.sh', 'root');
    expect(getNode(vfs, '/home/ubuntu/script.sh')?.owner).toBe('root');
  });

  it('moves files to Trash, restores them, and empties Trash cleanly', () => {
    let vfs = createInitialVfs();
    vfs = writeFile(vfs, '/home/ubuntu/Documentos/nota.txt', 'Conteudo importante');

    const moved = moveToTrash(vfs, '/home/ubuntu/Documentos/nota.txt');
    vfs = moved.vfs;
    expect(readFile(vfs, '/home/ubuntu/Documentos/nota.txt')).toBeNull();

    const trashItems = listTrash(vfs);
    expect(trashItems.some((t) => t.originalPath === '/home/ubuntu/Documentos/nota.txt')).toBe(true);

    const restored = restoreFromTrash(vfs, moved.record.trashName);
    vfs = restored.vfs;
    expect(restored.restoredPath).toBe('/home/ubuntu/Documentos/nota.txt');
    expect(readFile(vfs, '/home/ubuntu/Documentos/nota.txt')).toBe('Conteudo importante');

    const movedAgain = moveToTrash(vfs, '/home/ubuntu/Documentos/nota.txt');
    vfs = emptyTrash(movedAgain.vfs);
    expect(listTrash(vfs).length).toBe(0);
  });

  it('executes systemd, ufw, journalctl, crontab, dmesg, sudo, useradd and unix text pipes', () => {
    const vfs = createInitialVfs();
    const ctx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [] as string[],
      uptimeSec: 250,
    };

    expect(executeShellLine('systemctl status ssh', ctx).output).toContain('active (running)');
    expect(executeShellLine('systemctl stop ssh', ctx).output).toContain('parado');
    expect(executeShellLine('systemctl status ssh', ctx).output).toContain('inactive (dead)');
    expect(executeShellLine('systemctl start ssh', ctx).output).toContain('iniciado');

    expect(executeShellLine('ufw allow 8080/tcp', ctx).output).toContain('8080/tcp');
    expect(executeShellLine('ufw status numbered', ctx).output).toContain('8080/tcp');
    expect(executeShellLine('journalctl -n 5', ctx).output).toContain('ubuntu-mobile');
    expect(executeShellLine('crontab -l', ctx).output).toContain('apt update');
    const dmesgOut = executeShellLine('dmesg', ctx).output;
    expect(dmesgOut).toContain('ARM64');
    expect(dmesgOut).not.toMatch(/Apple|iPhone|iOS/i);

    const userRes = executeShellLine('sudo useradd dev', ctx);
    expect(userRes.output).toContain("Usuário 'dev' criado");
    expect(readFile(userRes.vfs, '/etc/passwd')).toContain('dev:x:');
    expect(getNode(userRes.vfs, '/home/dev')?.type).toBe('dir');

    const duRes = executeShellLine('du -sh /home/ubuntu', { ...ctx, vfs: userRes.vfs });
    expect(duRes.output).toContain('/home/ubuntu');
    expect(executeShellLine('which python3', ctx).output).toBe('/usr/bin/python3');

    const b64 = executeShellLine('echo "Ubuntu" | base64 | base64 -d', ctx);
    expect(b64.output).toBe('Ubuntu');

    expect(executeShellLine('echo "abc" | rev', ctx).output).toBe('cba');
    expect(executeShellLine('echo "ola mundo" | sed "s/mundo/Linux/"', ctx).output).toBe('ola Linux');

    vfs && expect(
      executeShellLine('printf_ignored', ctx).output,
    ).toContain('não encontrado');

    const sortedVfs = writeFile(vfs, '/home/ubuntu/lista.txt', 'b\na\nb\n');
    const sortUniq = executeShellLine('sort lista.txt | uniq', { ...ctx, vfs: sortedVfs });
    expect(sortUniq.output).toBe('a\nb');

    expect(executeShellLine('services', ctx).effects).toContainEqual({ type: 'openApp', appId: 'systemd' });
    expect(executeShellLine('clock', ctx).effects).toContainEqual({ type: 'openApp', appId: 'clock' });
    expect(executeShellLine('weather', ctx).effects).toContainEqual({ type: 'openApp', appId: 'weather' });
    expect(executeShellLine('camera', ctx).effects).toContainEqual({ type: 'openApp', appId: 'camera' });
    expect(executeShellLine('devtools', ctx).effects).toContainEqual({ type: 'openApp', appId: 'devtools' });
    expect(executeShellLine('htop', ctx).effects).toContainEqual({ type: 'openApp', appId: 'monitor' });
  });
});

describe('Chromium browser & Universal Custom App Store (snap / install-app)', () => {
  it('provides 30+ catalog apps, finds them by slug/name, and normalizes URLs/schemes', () => {
    expect(APP_STORE_CATALOG.length).toBeGreaterThanOrEqual(30);
    expect(findCatalogApp('youtube')?.target).toBe('https://m.youtube.com');
    expect(findCatalogApp('ChatGPT')?.target).toBe('https://chatgpt.com');
    expect(normalizeAppUrl('github.com')).toBe('https://github.com');
    expect(normalizeAppUrl('whatsapp://')).toBe('whatsapp://');
    expect(normalizeAppUrl('/home/ubuntu/Projetos/index.html')).toBe('/home/ubuntu/Projetos/index.html');
  });

  it('launches Chromium from shell and supports snap / install-app custom installs', () => {
    const vfs = createInitialVfs();
    const ctx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [] as string[],
      uptimeSec: 120,
    };

    const chr = executeShellLine('chromium https://google.com', ctx);
    expect(chr.effects).toContainEqual({
      type: 'openApp',
      appId: 'firefox',
      filePath: 'https://google.com',
    });

    const snapFind = executeShellLine('snap find youtube', ctx);
    expect(snapFind.output).toContain('YouTube');

    const snapInstall = executeShellLine('snap install youtube', ctx);
    expect(snapInstall.effects.some((e) => e.type === 'installCustomApp' && e.target === 'https://m.youtube.com')).toBe(true);

    const customInst = executeShellLine('install-app MeuSite exemplo.com', ctx);
    expect(customInst.effects.some((e) => e.type === 'installCustomApp' && e.name === 'MeuSite' && e.target === 'https://exemplo.com')).toBe(true);

    const snapRm = executeShellLine('snap remove youtube', ctx);
    expect(snapRm.effects).toContainEqual({ type: 'uninstallCustomApp', idOrName: 'youtube' });
  });
});

describe('Vault AES-256, CSV-to-SQL Studio, GNU nano, and REPL shell effects', () => {
  it('encrypts and decrypts Vault entries with AES-256-GCM and rejects wrong passwords', async () => {
    const pwd = generateStrongPassword(20);
    expect(pwd.length).toBe(20);

    const sample = [
      { id: '1', title: 'GitHub', username: 'dev', password: pwd, updatedAt: Date.now() },
    ];
    const cipher = await encryptVault(sample, 'MestraSegura123');
    expect(cipher).not.toContain(pwd);

    const decrypted = await decryptVault(cipher, 'MestraSegura123');
    expect(decrypted.length).toBe(1);
    expect(decrypted[0].password).toBe(pwd);

    await expect(decryptVault(cipher, 'SenhaErrada')).rejects.toThrow();
  });

  it('converts CSV to SQL script and executes cleanly in runSqlLocal', () => {
    const csv = 'nome,idade\nAna,28\nBruno,34\n';
    const script = csvToSqlScript('pessoas', csv);
    const res = runSqlLocal(script);
    expect(res.isError).toBe(false);
    expect(res.output).toContain('Ana');
    expect(res.output).toContain('| 2            |');
  });

  it('dispatches nano, python3/node REPL, and new app shortcuts from shell', () => {
    const vfs = createInitialVfs();
    const ctx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [] as string[],
      uptimeSec: 120,
    };

    expect(executeShellLine('nano notas.txt', ctx).effects).toContainEqual({
      type: 'openNano',
      filePath: '/home/ubuntu/notas.txt',
    });
    expect(executeShellLine('python3', ctx).effects).toContainEqual({
      type: 'startRepl',
      lang: 'python',
    });
    expect(executeShellLine('node', ctx).effects).toContainEqual({
      type: 'startRepl',
      lang: 'node',
    });
    expect(executeShellLine('vault', ctx).effects).toContainEqual({ type: 'openApp', appId: 'vault' });
    expect(executeShellLine('tasks', ctx).effects).toContainEqual({ type: 'openApp', appId: 'tasks' });
    expect(executeShellLine('sqlstudio', ctx).effects).toContainEqual({ type: 'openApp', appId: 'sqlstudio' });
    expect(executeShellLine('qr', ctx).effects).toContainEqual({ type: 'openApp', appId: 'converter' });
  });
});

describe('Full Backup, Multi-file Web Bundler, Docker, AI, NetTools, and Games', () => {
  it('bundles relative CSS, JS, and images from VFS into standalone HTML', () => {
    let vfs = createInitialVfs();
    vfs = writeFile(vfs, '/home/ubuntu/Projetos/style.css', 'body { color: red; }');
    vfs = writeFile(vfs, '/home/ubuntu/Projetos/app.js', 'console.log("multi ok");');
    vfs = writeFile(
      vfs,
      '/home/ubuntu/Projetos/multi.html',
      '<html><head><link rel="stylesheet" href="style.css"></head><body><script src="app.js"></script></body></html>',
    );
    const bundled = bundleLocalHtml(vfs, '/home/ubuntu/Projetos/multi.html');
    expect(bundled).toContain('<style>/* style.css */\nbody { color: red; }</style>');
    expect(bundled).toContain('<script>/* app.js */\nconsole.log("multi ok");</script>');
  });

  it('exports and restores full system backup payload', () => {
    let vfs = createInitialVfs();
    vfs = writeFile(vfs, '/home/ubuntu/backup_marker.txt', 'sideloadly-safe');
    const json = exportFullSystemBackup(vfs);
    const restored = restoreFullSystemBackup(json);
    expect(readFile(restored.vfs, '/home/ubuntu/backup_marker.txt')).toBe('sideloadly-safe');
  });

  it('manages Docker containers via runDockerCommand and dispatches AI/NetTools/Games from shell', () => {
    expect(runDockerCommand(['ps', '-a'])).toContain('ubuntu-nginx');
    expect(runDockerCommand(['run', '-d', '--name', 'web', '-p', '3000:80', 'node:22'])).toContain('iniciado');
    expect(runDockerCommand(['stop', 'web'])).toContain('parado');
    expect(runDockerCommand(['logs', 'web'])).toContain('Container stopped');
    expect(runDockerCommand(['rm', 'web'])).toContain('removido');

    const vfs = createInitialVfs();
    const ctx = {
      vfs,
      cwd: '/home/ubuntu',
      userName: 'ubuntu',
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [] as string[],
      uptimeSec: 120,
    };
    expect(executeShellLine('docker ps', ctx).output).toContain('ubuntu-nginx');
    expect(executeShellLine('ai como listar arquivos', ctx).effects).toContainEqual({
      type: 'openApp',
      appId: 'ai',
      filePath: 'como listar arquivos',
    });
    expect(executeShellLine('nettools', ctx).effects).toContainEqual({ type: 'openApp', appId: 'nettools' });
    expect(executeShellLine('games', ctx).effects).toContainEqual({ type: 'openApp', appId: 'games' });
  });
});

describe('AI Agent parser, Remote PC 4.0 adaptive profile & Native System fallbacks', () => {
  it('parses ubuntu-file, ubuntu-cmd, bash and ubuntu-webapp blocks from AI markdown', () => {
    const md = [
      'Vou criar o arquivo:',
      '```ubuntu-file:/home/ubuntu/Projetos/app.py',
      'print("Ubuntu 26.04")',
      '```',
      'Depois execute:',
      '```ubuntu-cmd',
      'python3 /home/ubuntu/Projetos/app.py',
      '```',
      'Ou:',
      '```bash',
      'ls -la /home/ubuntu/Projetos',
      '```',
      'Instale o site:',
      '```ubuntu-webapp',
      '{"name":"GitHub","url":"https://github.com","emoji":"🐙"}',
      '```',
    ].join('\n');

    const actions = parseAiAgentActions(md);
    expect(actions).toHaveLength(4);
    expect(actions[0]).toEqual({
      type: 'writeFile',
      path: '/home/ubuntu/Projetos/app.py',
      content: 'print("Ubuntu 26.04")',
    });
    expect(actions[1]).toEqual({
      type: 'runCommand',
      command: 'python3 /home/ubuntu/Projetos/app.py',
    });
    expect(actions[2]).toEqual({
      type: 'runCommand',
      command: 'ls -la /home/ubuntu/Projetos',
    });
    expect(actions[3]).toEqual({
      type: 'installWebApp',
      name: 'GitHub',
      url: 'https://github.com',
      emoji: '🐙',
    });
  });

  it('computes adaptive stream quality profiles across 4G/5G/Wi-Fi latency tiers', () => {
    expect(computeAdaptiveStreamProfile(100, 3, 60)).toEqual({ fps: 5, quality: 80, label: 'Excelente' });
    expect(computeAdaptiveStreamProfile(300, 5, 80)).toEqual({ fps: 3, quality: 62, label: 'Estável' });
    expect(computeAdaptiveStreamProfile(700, 3, 62)).toEqual({ fps: 2, quality: 45, label: '4G/Moderado' });
    expect(computeAdaptiveStreamProfile(1200, 2, 45)).toEqual({ fps: 1, quality: 32, label: 'Econômico' });
  });

  it('provides safe non-native fallbacks for nativeSystem APIs and clean codeRunner messages', async () => {
    const devStatus = await getDeviceStatus();
    expect(devStatus).toHaveProperty('torchOn', false);

    const bio = await authenticateBiometric();
    expect(bio.success).toBe(false);

    const notif = await scheduleNativeNotification({
      id: 'test_notif',
      title: 'Teste',
      body: 'Corpo',
      delaySeconds: 10,
    });
    expect(notif).toBe(false);

    const codeRes = await executeCodeUniversal({
      filePath: 'main.rs',
      source: 'fn main() {}',
      mode: 'cloud',
      customServerUrl: 'http://127.0.0.1:9/unavailable',
      runBash: () => '',
    });
    expect(codeRes.isError).toBe(true);
    expect(codeRes.output).not.toMatch(/iPhone|iOS|Apple/i);
  });

  it('colorizes ANSI escape sequences and semantic terminal lines cleanly', () => {
    const ansiTokens = colorizeTerminalLine('\x1b[1;32mOK\x1b[0m build /home/ubuntu/app.py');
    expect(ansiTokens[0]).toEqual({ text: 'OK', color: '#4ADE80', bold: true });
    expect(ansiTokens.map((t) => t.text).join('')).toBe('OK build /home/ubuntu/app.py');

    const errTokens = colorizeTerminalLine('Error: falha ao conectar');
    expect(errTokens[0]?.color).toBe('#F87171');

    const okTokens = colorizeTerminalLine('active (running)');
    expect(okTokens[0]?.color).toBe('#4ADE80');

    const pathTokens = colorizeTerminalLine('salvo em /home/ubuntu/Projetos/app.py!');
    expect(pathTokens.some((t) => t.text === '/home/ubuntu/Projetos/app.py!' && t.color === '#38BDF8')).toBe(true);
  });

  it('includes extended OS storage keys in fullBackup, loads default tasks safely, and roundtrips encrypted cloudSync backup', async () => {
    expect(BACKUP_STORAGE_KEYS).toContain('ubuntu_ai_chats_v2');
    expect(BACKUP_STORAGE_KEYS).toContain('ubuntu_clipboard_v1');
    expect(BACKUP_STORAGE_KEYS).toContain('ubuntu_desktop_folders_v1');
    expect(BACKUP_STORAGE_KEYS).toContain('ubuntu_notifications_v1');
    expect(BACKUP_STORAGE_KEYS).toContain('ubuntu_terminal_snippets_v1');

    const tasks = loadTasks();
    expect(Array.isArray(tasks)).toBe(true);

    let vfs = createInitialVfs();
    vfs = writeFile(vfs, '/home/ubuntu/cloud_check.txt', 'ubuntu-gist-sync-ok');
    const cipher = await encodeEncryptedBackup(vfs, 'senha-secreta-123');
    const restored = await decodeEncryptedBackup(cipher, 'senha-secreta-123');
    expect(readFile(restored.vfs, '/home/ubuntu/cloud_check.txt')).toBe('ubuntu-gist-sync-ok');
  });

  it('parses Spotlight > quick commands and ignores regular search queries', () => {
    expect(parseQuickCommand('ubuntu terminal')).toBeNull();
    expect(parseQuickCommand('>')).toBeNull();
    expect(parseQuickCommand('> foco')).toEqual({
      type: 'setProfile',
      profile: 'focus',
      label: 'Ativar Perfil Foco (DND)',
    });
    expect(parseQuickCommand('> lanterna')).toEqual({
      type: 'toggleTorch',
      label: 'Alternar Lanterna do dispositivo',
    });
    expect(parseQuickCommand('> print')).toEqual({
      type: 'screenshot',
      label: 'Tirar Screenshot e salvar na Galeria',
    });
    expect(parseQuickCommand('> terminal')).toEqual({
      type: 'openApp',
      appId: 'terminal',
      label: 'Abrir terminal',
    });
    expect(parseQuickCommand('> timer 15')).toEqual({
      type: 'startTimer',
      minutes: 15,
      label: 'Iniciar Timer de 15 min',
    });
  });

  it('computes line diffs and converts between JSON, YAML, and CSV', () => {
    const diff = computeLineDiff('a\nb\nc', 'a\nx\nc\nd');
    expect(diff.some((d) => d.type === 'remove' && d.text === 'b')).toBe(true);
    expect(diff.some((d) => d.type === 'add' && d.text === 'x')).toBe(true);
    expect(diff.some((d) => d.type === 'add' && d.text === 'd')).toBe(true);

    const yaml = jsonToYaml({ distro: 'Ubuntu', version: 26, tags: ['linux', 'ios'] });
    expect(yaml).toContain('distro: Ubuntu');
    expect(yaml).toContain('- linux');
    const back = yamlToJson(yaml) as { distro: string; version: number; tags: string[] };
    expect(back.distro).toBe('Ubuntu');
    expect(back.version).toBe(26);
    expect(back.tags).toEqual(['linux', 'ios']);

    const csv = jsonToCsv([
      { nome: 'Ana', val: 10 },
      { nome: 'Bia, Jr', val: 20 },
    ]);
    expect(csv).toContain('nome,val');
    expect(csv).toContain('"Bia, Jr",20');
  });

  it('roundtrips vCard 3.0 contacts via exportVCard and parseVCard', () => {
    const exported = exportVCard([
      {
        id: '1',
        name: 'Ubuntu User',
        phone: '+55 11 98888-7777',
        email: 'dev@ubuntu.local',
        org: 'Ubuntu Mobile',
        notes: 'Linha 1\nLinha 2',
      },
    ]);
    expect(exported).toContain('BEGIN:VCARD');
    const parsed = parseVCard(exported);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.name).toBe('Ubuntu User');
    expect(parsed[0]?.phone).toBe('+55 11 98888-7777');
    expect(parsed[0]?.email).toBe('dev@ubuntu.local');
    expect(parsed[0]?.org).toBe('Ubuntu Mobile');
    expect(parsed[0]?.notes).toBe('Linha 1\nLinha 2');
  });

  it('parses RSS 2.0 and Atom feeds cleanly without DOMParser and includes all 7 new backup keys', () => {
    const rssXml = `<rss version="2.0"><channel><item><title><![CDATA[Ubuntu 26.04 Mobile]]></title><link>https://ubuntu.com/mobile</link><pubDate>2026-12-01</pubDate><description><![CDATA[<p>Novidades do &amp; terminal.</p>]]></description></item></channel></rss>`;
    const rssItems = parseRssXml(rssXml);
    expect(rssItems).toHaveLength(1);
    expect(rssItems[0]?.title).toBe('Ubuntu 26.04 Mobile');
    expect(rssItems[0]?.link).toBe('https://ubuntu.com/mobile');
    expect(rssItems[0]?.summary).toBe('Novidades do & terminal.');

    const atomXml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom News</title><link rel="alternate" href="https://example.org/post"/><updated>2026-12-02</updated><summary>Resumo Atom</summary></entry></feed>`;
    const atomItems = parseRssXml(atomXml);
    expect(atomItems).toHaveLength(1);
    expect(atomItems[0]?.title).toBe('Atom News');
    expect(atomItems[0]?.link).toBe('https://example.org/post');

    for (const key of [
      'ubuntu_automations_v1',
      'ubuntu_wallet_v1',
      'ubuntu_habits_v1',
      'ubuntu_contacts_v1',
      'ubuntu_rss_v1',
      'ubuntu_games_highscores_v1',
      'ubuntu_secret_files_cipher_v1',
    ]) {
      expect(BACKUP_STORAGE_KEYS).toContain(key);
    }
  });
});
