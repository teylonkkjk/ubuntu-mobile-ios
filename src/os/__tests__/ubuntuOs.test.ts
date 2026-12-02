import { describe, expect, it } from 'vitest';
import { runCodeSource, runJavaScript, runPython } from '../codeRunner';
import { executeShellLine, getAutocompleteSuggestions } from '../shellEngine';
import {
  createInitialVfs,
  ISO_DATA,
  listDir,
  normalizePath,
  readFile,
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
      hostname: 'ubuntu-iphone',
      history: [],
      installedExtra: [],
      uptimeSec: 90,
    };

    const neo = executeShellLine('neofetch', ctx);
    expect(neo.output).toContain('Resolute Raccoon');
    expect(neo.output).toContain(String(ISO_DATA.squashfsInodes));

    const py = executeShellLine('python3 ola.py', ctx);
    expect(py.output).toContain('Ubuntu 26.04 Resolute Raccoon rodando em: iPhone 16');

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
});
