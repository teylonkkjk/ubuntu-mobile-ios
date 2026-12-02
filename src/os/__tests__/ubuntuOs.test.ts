import { describe, expect, it } from 'vitest';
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
});
