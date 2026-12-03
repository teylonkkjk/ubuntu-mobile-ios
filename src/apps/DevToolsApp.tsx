import { Braces, Check, Copy, Eye, FileDiff, GitBranch, Hash, KeyRound, Lock, Monitor, Palette, Play, Regex, Smartphone, Tablet, Terminal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { computeLineDiff, jsonToCsv, jsonToYaml, yamlToJson } from '../os/devHelpers';
import { findGitRoot, runGitCommand, type GitRepoState } from '../os/gitEngine';
import { readFile, type VfsNode } from '../os/vfs';
import { useUbuntu } from '../os/useUbuntuStore';
import { bundleLocalHtml } from '../os/webBundler';

type ToolTab = 'base64' | 'hash' | 'json' | 'jwt' | 'regex' | 'chmod' | 'preview' | 'git' | 'diff';

function collectVfsFilesByExt(node: VfsNode, basePath: string, exts?: string[]): string[] {
  if (node.type === 'file') {
    if (!exts || exts.some((ext) => basePath.toLowerCase().endsWith(ext))) {
      return [basePath];
    }
    return [];
  }
  const out: string[] = [];
  for (const child of Object.values(node.children || {})) {
    const childPath = basePath === '/' ? `/${child.name}` : `${basePath}/${child.name}`;
    out.push(...collectVfsFilesByExt(child, childPath, exts));
  }
  return out;
}

function collectGitRepoRoots(node: VfsNode, basePath: string): string[] {
  if (node.type !== 'dir') return [];
  const out: string[] = [];
  if (node.children?.['.git']) {
    out.push(basePath);
  }
  for (const child of Object.values(node.children || {})) {
    if (child.type === 'dir' && child.name !== '.git') {
      const childPath = basePath === '/' ? `/${child.name}` : `${basePath}/${child.name}`;
      out.push(...collectGitRepoRoots(child, childPath));
    }
  }
  return out;
}

async function digestHex(algo: 'SHA-256' | 'SHA-1', input: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    return 'WebCrypto indisponível neste contexto.';
  }
  const buf = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest(algo, buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function DevToolsApp() {
  const { showToast, vfs, setVfs, cwd } = useUbuntu();
  const [tab, setTab] = useState<ToolTab>('base64');

  // Preview Live HTML
  const htmlFiles = useMemo(() => collectVfsFilesByExt(vfs, '', ['.html', '.htm']), [vfs]);
  const [previewPath, setPreviewPath] = useState<string>('');
  const [previewViewport, setPreviewViewport] = useState<'mobile' | 'tablet' | 'desktop'>('mobile');
  const [previewNonce, setPreviewNonce] = useState(1);
  const [previewLogs, setPreviewLogs] = useState<{ level: string; msg: string; time: string }[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(true);

  useEffect(() => {
    if (!previewPath && htmlFiles.length > 0) {
      setPreviewPath(htmlFiles[0]);
    }
  }, [htmlFiles, previewPath]);

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.data && typeof ev.data === 'object' && '__ubuntuPreviewLog' in ev.data) {
        const entry = (ev.data as { __ubuntuPreviewLog: { level: string; msg: string } }).__ubuntuPreviewLog;
        setPreviewLogs((prev) => [
          ...prev.slice(-49),
          {
            level: entry.level,
            msg: entry.msg,
            time: new Date().toLocaleTimeString('pt-BR', { hour12: false }),
          },
        ]);
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const previewDoc = useMemo(() => {
    if (!previewPath) return '';
    const bundled = bundleLocalHtml(vfs, previewPath);
    if (!bundled) return '';
    const hook = `<script>
(function(){
  function send(level, args){
    try {
      var text = Array.prototype.slice.call(args).map(function(a){
        if (typeof a === 'object') { try { return JSON.stringify(a); } catch(e){ return String(a); } }
        return String(a);
      }).join(' ');
      parent.postMessage({ __ubuntuPreviewLog: { level: level, msg: text } }, '*');
    } catch(e){}
  }
  ['log','warn','error'].forEach(function(lv){
    var orig = console[lv];
    console[lv] = function(){ send(lv, arguments); if (orig) orig.apply(console, arguments); };
  });
  window.addEventListener('error', function(e){ send('error', [e.message || 'Erro de script']); });
})();
</script>`;
    if (bundled.includes('<head>')) return bundled.replace('<head>', `<head>${hook}`);
    return `${hook}${bundled}`;
  }, [vfs, previewPath]);

  // Git Visual
  const gitRepos = useMemo(() => collectGitRepoRoots(vfs, ''), [vfs]);
  const [selectedRepo, setSelectedRepo] = useState<string>(() => findGitRoot(vfs, cwd) || '');
  const [commitMsg, setCommitMsg] = useState('');
  const [selectedCommitHash, setSelectedCommitHash] = useState<string>('WORKING');
  const [gitOutput, setGitOutput] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedRepo && gitRepos.length > 0) {
      setSelectedRepo(gitRepos[0]);
    }
  }, [gitRepos, selectedRepo]);

  const gitState = useMemo((): GitRepoState | null => {
    if (!selectedRepo) return null;
    const raw = readFile(vfs, `${selectedRepo}/.git/repo.json`);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as GitRepoState;
    } catch {
      return null;
    }
  }, [vfs, selectedRepo]);

  const gitVisualDiff = useMemo(() => {
    if (!gitState) return [] as { file: string; lines: ReturnType<typeof computeLineDiff> }[];
    if (selectedCommitHash === 'WORKING') {
      const headHash = gitState.branches[gitState.branch];
      const headCommit = headHash ? gitState.commits.find((c) => c.hash === headHash) : null;
      const headFiles = headCommit?.files || {};
      const out: { file: string; lines: ReturnType<typeof computeLineDiff> }[] = [];
      const allVfsFiles = collectVfsFilesByExt(vfs, '').filter((p) => p.startsWith(`${selectedRepo}/`) && !p.includes('/.git/'));
      const keys = new Set<string>([
        ...Object.keys(headFiles),
        ...allVfsFiles.map((p) => p.slice(selectedRepo.length + 1)),
      ]);
      for (const rel of Array.from(keys).sort()) {
        const before = headFiles[rel] ?? '';
        const after = readFile(vfs, `${selectedRepo}/${rel}`) ?? '';
        if (before !== after) {
          out.push({ file: rel, lines: computeLineDiff(before, after) });
        }
      }
      return out;
    }
    const cm = gitState.commits.find((c) => c.hash === selectedCommitHash);
    if (!cm) return [];
    const parent = cm.parent ? gitState.commits.find((c) => c.hash === cm.parent) : null;
    const parentFiles = parent?.files || {};
    const keys = new Set<string>([...Object.keys(parentFiles), ...Object.keys(cm.files)]);
    const out: { file: string; lines: ReturnType<typeof computeLineDiff> }[] = [];
    for (const rel of Array.from(keys).sort()) {
      const before = parentFiles[rel] ?? '';
      const after = cm.files[rel] ?? '';
      if (before !== after) {
        out.push({ file: rel, lines: computeLineDiff(before, after) });
      }
    }
    return out;
  }, [gitState, selectedCommitHash, selectedRepo, vfs]);

  // Diff & YAML/CSV Converter
  const allVfsFiles = useMemo(() => collectVfsFilesByExt(vfs, '').filter((p) => !p.includes('/.git/')), [vfs]);
  const [diffFileA, setDiffFileA] = useState('');
  const [diffFileB, setDiffFileB] = useState('');
  const [diffTextA, setDiffTextA] = useState('linha 1\nporta: 3000\nmodo: dev');
  const [diffTextB, setDiffTextB] = useState('linha 1\nporta: 8080\nmodo: prod\ncache: true');
  const [convInput, setConvInput] = useState('{\n  "sistema": "Ubuntu Mobile",\n  "versao": 26.04,\n  "apps": ["Terminal", "Arquivos", "DevTools"]\n}');
  const [convOutput, setConvOutput] = useState('');

  const fileDiffLines = useMemo(() => computeLineDiff(diffTextA, diffTextB), [diffTextA, diffTextB]);

  // Base64
  const [b64In, setB64In] = useState('Ubuntu 26.04 Mobile');
  const [b64Out, setB64Out] = useState('');

  // Hash
  const [hashIn, setHashIn] = useState('ubuntu');
  const [sha256, setSha256] = useState('');
  const [sha1, setSha1] = useState('');

  // JSON
  const [jsonText, setJsonText] = useState('{"distro":"Ubuntu 26.04","arch":"arm64","ok":true}');
  const [jsonMsg, setJsonMsg] = useState<string | null>(null);

  // JWT
  const [jwtIn, setJwtIn] = useState('');

  // Regex
  const [rxPattern, setRxPattern] = useState('[a-z]+@[a-z]+\\.[a-z]{2,}');
  const [rxFlags, setRxFlags] = useState('gi');
  const [rxSample, setRxSample] = useState('Contatos: dev@ubuntu.com e suporte@canonical.com');

  // Chmod + Hex
  const [bits, setBits] = useState({
    ur: true, uw: true, ux: true,
    gr: true, gw: false, gx: true,
    or: true, ow: false, ox: true,
  });
  const [hexColor, setHexColor] = useState('#E95420');

  useEffect(() => {
    let alive = true;
    void Promise.all([digestHex('SHA-256', hashIn), digestHex('SHA-1', hashIn)]).then(([h256, h1]) => {
      if (!alive) return;
      setSha256(h256);
      setSha1(h1);
    });
    return () => {
      alive = false;
    };
  }, [hashIn]);

  const copyText = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      showToast('Copiado para a área de transferência');
    } catch {
      showToast('Texto pronto para seleção manual');
    }
  };

  const encodeB64 = () => {
    const bytes = new TextEncoder().encode(b64In);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    setB64Out(btoa(bin));
  };

  const decodeB64 = () => {
    try {
      const bin = atob(b64In.trim());
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      setB64Out(new TextDecoder().decode(bytes));
    } catch {
      setB64Out('Erro: string Base64 inválida.');
    }
  };

  const jwtDecoded = useMemo(() => {
    if (!jwtIn.trim()) return null;
    const parts = jwtIn.trim().split('.');
    if (parts.length < 2) return { error: 'Token JWT deve ter header.payload[.signature]' };
    const decodePart = (p: string) => {
      const norm = p.replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(norm));
    };
    try {
      const header = decodePart(parts[0]);
      const payload = decodePart(parts[1]);
      return { header, payload };
    } catch {
      return { error: 'Não foi possível decodificar Base64Url do JWT.' };
    }
  }, [jwtIn]);

  const regexMatches = useMemo(() => {
    if (!rxPattern) return { matches: [] as string[], error: null as string | null };
    try {
      const rx = new RegExp(rxPattern, rxFlags);
      const all = Array.from(rxSample.matchAll(rxFlags.includes('g') ? rx : new RegExp(rxPattern, `${rxFlags}g`)));
      return { matches: all.map((m) => m[0]), error: null };
    } catch (err) {
      return { matches: [], error: err instanceof Error ? err.message : String(err) };
    }
  }, [rxPattern, rxFlags, rxSample]);

  const chmodOctal =
    `${(bits.ur ? 4 : 0) + (bits.uw ? 2 : 0) + (bits.ux ? 1 : 0)}` +
    `${(bits.gr ? 4 : 0) + (bits.gw ? 2 : 0) + (bits.gx ? 1 : 0)}` +
    `${(bits.or ? 4 : 0) + (bits.ow ? 2 : 0) + (bits.ox ? 1 : 0)}`;

  const chmodRwx =
    `${bits.ur ? 'r' : '-'}${bits.uw ? 'w' : '-'}${bits.ux ? 'x' : '-'}` +
    `${bits.gr ? 'r' : '-'}${bits.gw ? 'w' : '-'}${bits.gx ? 'x' : '-'}` +
    `${bits.or ? 'r' : '-'}${bits.ow ? 'w' : '-'}${bits.ox ? 'x' : '-'}`;

  const rgbParsed = useMemo(() => {
    const clean = hexColor.replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 'RGB inválido';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgb(${r}, ${g}, ${b})`;
  }, [hexColor]);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'base64' as const, label: 'Base64', icon: Lock },
          { id: 'hash' as const, label: 'SHA Hash', icon: Hash },
          { id: 'json' as const, label: 'JSON', icon: Braces },
          { id: 'jwt' as const, label: 'JWT', icon: KeyRound },
          { id: 'regex' as const, label: 'Regex', icon: Regex },
          { id: 'chmod' as const, label: 'Chmod & Cor', icon: Palette },
          { id: 'preview' as const, label: 'Live Preview', icon: Eye },
          { id: 'git' as const, label: 'Git Visual', icon: GitBranch },
          { id: 'diff' as const, label: 'Diff & YAML', icon: FileDiff },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`yaru-btn ${tab === t.id ? 'primary' : ''}`}
            style={{ padding: '6px 10px', fontSize: 12, flexShrink: 0 }}
            onClick={() => setTab(t.id)}
          >
            <t.icon size={13} /> {t.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === 'base64' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <textarea
              className="yaru-input mono"
              rows={4}
              style={{ fontSize: 16 }}
              value={b64In}
              onChange={(e) => setB64In(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="yaru-btn primary" style={{ flex: 1 }} onClick={encodeB64}>
                Codificar Base64
              </button>
              <button type="button" className="yaru-btn" style={{ flex: 1 }} onClick={decodeB64}>
                Decodificar
              </button>
            </div>
            {b64Out && (
              <div className="mono" style={{ background: '#0B0B10', padding: 10, borderRadius: 8, fontSize: 12.5, wordBreak: 'break-all' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: '#9CA3AF' }}>Resultado:</span>
                  <button type="button" className="yaru-btn" style={{ padding: '2px 7px', fontSize: 11 }} onClick={() => void copyText(b64Out)}>
                    <Copy size={11} /> Copiar
                  </button>
                </div>
                {b64Out}
              </div>
            )}
          </div>
        )}

        {tab === 'hash' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <textarea
              className="yaru-input mono"
              rows={3}
              style={{ fontSize: 16 }}
              placeholder="Texto para gerar hash criptográfico..."
              value={hashIn}
              onChange={(e) => setHashIn(e.target.value)}
            />
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>SHA-256</div>
              <div className="mono" style={{ fontSize: 12, wordBreak: 'break-all', background: '#0B0B10', padding: 8, borderRadius: 8 }}>
                {sha256}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>SHA-1</div>
              <div className="mono" style={{ fontSize: 12, wordBreak: 'break-all', background: '#0B0B10', padding: 8, borderRadius: 8 }}>
                {sha1}
              </div>
            </div>
          </div>
        )}

        {tab === 'json' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <textarea
              className="yaru-input mono"
              rows={7}
              style={{ fontSize: 16 }}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="yaru-btn primary"
                style={{ flex: 1 }}
                onClick={() => {
                  try {
                    setJsonText(JSON.stringify(JSON.parse(jsonText), null, 2));
                    setJsonMsg('JSON válido e formatado.');
                  } catch (err) {
                    setJsonMsg(`Erro JSON: ${err instanceof Error ? err.message : String(err)}`);
                  }
                }}
              >
                Formatar
              </button>
              <button
                type="button"
                className="yaru-btn"
                style={{ flex: 1 }}
                onClick={() => {
                  try {
                    setJsonText(JSON.stringify(JSON.parse(jsonText)));
                    setJsonMsg('JSON minificado.');
                  } catch (err) {
                    setJsonMsg(`Erro JSON: ${err instanceof Error ? err.message : String(err)}`);
                  }
                }}
              >
                Minificar
              </button>
            </div>
            {jsonMsg && (
              <div style={{ fontSize: 12, color: jsonMsg.startsWith('Erro') ? '#F87171' : '#4ADE80' }}>
                <Check size={12} style={{ display: 'inline', marginRight: 4 }} />
                {jsonMsg}
              </div>
            )}
          </div>
        )}

        {tab === 'jwt' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <textarea
              className="yaru-input mono"
              rows={4}
              style={{ fontSize: 16 }}
              placeholder="Cole um token JWT (eyJ...) para inspecionar header e payload"
              value={jwtIn}
              onChange={(e) => setJwtIn(e.target.value)}
            />
            {jwtDecoded && 'error' in jwtDecoded && (
              <div style={{ color: '#F87171', fontSize: 12.5 }}>{jwtDecoded.error}</div>
            )}
            {jwtDecoded && !('error' in jwtDecoded) && (
              <pre className="mono" style={{ background: '#0B0B10', padding: 10, borderRadius: 8, fontSize: 11.5, overflowX: 'auto', margin: 0 }}>
                {JSON.stringify(jwtDecoded, null, 2)}
              </pre>
            )}
          </div>
        )}

        {tab === 'regex' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="yaru-input mono"
                style={{ flex: 1, fontSize: 16 }}
                placeholder="Padrão RegExp"
                value={rxPattern}
                onChange={(e) => setRxPattern(e.target.value)}
              />
              <input
                className="yaru-input mono"
                style={{ width: 65, fontSize: 16 }}
                value={rxFlags}
                onChange={(e) => setRxFlags(e.target.value)}
              />
            </div>
            <textarea
              className="yaru-input mono"
              rows={4}
              style={{ fontSize: 16 }}
              value={rxSample}
              onChange={(e) => setRxSample(e.target.value)}
            />
            {regexMatches.error ? (
              <div style={{ color: '#F87171', fontSize: 12 }}>{regexMatches.error}</div>
            ) : (
              <div style={{ fontSize: 12.5 }}>
                <strong>Correspondências ({regexMatches.matches.length}):</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                  {regexMatches.matches.map((m, idx) => (
                    <span
                      key={`${m}_${idx}`}
                      className="mono"
                      style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(233,84,32,0.2)', border: '1px solid #E95420', fontSize: 12 }}
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'chmod' && (
          <>
            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Calculadora Chmod Linux</strong>
                <span className="mono" style={{ fontSize: 18, fontWeight: 800, color: 'var(--yaru-accent)' }}>
                  {chmodOctal} ({chmodRwx})
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 12 }}>
                {[
                  { group: 'Dono (u)', keys: ['ur', 'uw', 'ux'] as const },
                  { group: 'Grupo (g)', keys: ['gr', 'gw', 'gx'] as const },
                  { group: 'Outros (o)', keys: ['or', 'ow', 'ox'] as const },
                ].map((col) => (
                  <div key={col.group} style={{ background: 'var(--yaru-surface-elevated)', padding: 8, borderRadius: 8 }}>
                    <strong style={{ display: 'block', marginBottom: 4 }}>{col.group}</strong>
                    {(['Ler (r)', 'Escrever (w)', 'Executar (x)'] as const).map((lbl, i) => {
                      const k = col.keys[i];
                      return (
                        <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                          <input
                            type="checkbox"
                            checked={bits[k]}
                            onChange={(e) => setBits((prev) => ({ ...prev, [k]: e.target.checked }))}
                          />
                          {lbl}
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="mono" style={{ background: '#0B0B10', padding: 8, borderRadius: 8, fontSize: 12 }}>
                chmod {chmodOctal} meu_script.sh
              </div>
            </div>

            <div className="yaru-card" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 42, height: 42, borderRadius: 10, background: hexColor, border: '1px solid var(--yaru-border)', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <input
                  className="yaru-input mono"
                  style={{ fontSize: 16 }}
                  value={hexColor}
                  onChange={(e) => setHexColor(e.target.value)}
                />
                <div className="mono" style={{ fontSize: 12, color: 'var(--yaru-text-dim)', marginTop: 4 }}>{rgbParsed}</div>
              </div>
            </div>
          </>
        )}

        {tab === 'preview' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 360 }}>
            <div className="yaru-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="yaru-input mono"
                style={{ flex: 1, minWidth: 160, fontSize: 13 }}
                value={previewPath}
                onChange={(e) => {
                  setPreviewPath(e.target.value);
                  setPreviewLogs([]);
                  setPreviewNonce((n) => n + 1);
                }}
              >
                {htmlFiles.length === 0 ? (
                  <option value="">Nenhum .html no sistema de arquivos</option>
                ) : (
                  htmlFiles.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))
                )}
              </select>
              <button
                type="button"
                className={`yaru-btn ${previewViewport === 'mobile' ? 'primary' : ''}`}
                style={{ padding: '6px 8px' }}
                onClick={() => setPreviewViewport('mobile')}
                title="Celular (375px)"
              >
                <Smartphone size={14} />
              </button>
              <button
                type="button"
                className={`yaru-btn ${previewViewport === 'tablet' ? 'primary' : ''}`}
                style={{ padding: '6px 8px' }}
                onClick={() => setPreviewViewport('tablet')}
                title="Tablet (768px)"
              >
                <Tablet size={14} />
              </button>
              <button
                type="button"
                className={`yaru-btn ${previewViewport === 'desktop' ? 'primary' : ''}`}
                style={{ padding: '6px 8px' }}
                onClick={() => setPreviewViewport('desktop')}
                title="Desktop (100%)"
              >
                <Monitor size={14} />
              </button>
              <button
                type="button"
                className="yaru-btn primary"
                style={{ padding: '6px 10px', fontSize: 12 }}
                onClick={() => {
                  setPreviewLogs([]);
                  setPreviewNonce((n) => n + 1);
                }}
              >
                <Play size={13} /> Recarregar
              </button>
            </div>

            {previewDoc ? (
              <div style={{ flex: 1, minHeight: 240, display: 'flex', justifyContent: 'center', background: '#111116', borderRadius: 12, padding: 8, overflow: 'auto', border: '1px solid var(--yaru-border)' }}>
                <iframe
                  key={`${previewPath}_${previewNonce}`}
                  title="Live HTML Preview"
                  sandbox="allow-scripts"
                  srcDoc={previewDoc}
                  style={{
                    width: previewViewport === 'mobile' ? 375 : previewViewport === 'tablet' ? 768 : '100%',
                    maxWidth: '100%',
                    height: '100%',
                    minHeight: 230,
                    background: '#fff',
                    borderRadius: 10,
                    border: 'none',
                  }}
                />
              </div>
            ) : (
              <div className="yaru-card" style={{ fontSize: 13, color: 'var(--yaru-text-dim)' }}>
                Crie um arquivo <code>.html</code> em <code>~/Projetos</code> (via Terminal ou Editor de Código) para visualizar ao vivo aqui com CSS/JS locais embutidos.
              </div>
            )}

            <div className="yaru-card" style={{ padding: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '4px 8px', fontSize: 12 }}
                  onClick={() => setConsoleOpen((v) => !v)}
                >
                  <Terminal size={13} /> Console ({previewLogs.length})
                </button>
                {previewLogs.length > 0 && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ padding: '4px 8px', fontSize: 11.5 }}
                    onClick={() => setPreviewLogs([])}
                  >
                    Limpar
                  </button>
                )}
              </div>
              {consoleOpen && (
                <div className="mono" style={{ maxHeight: 110, overflowY: 'auto', marginTop: 6, background: '#0B0B10', borderRadius: 8, padding: 6, fontSize: 11.5 }}>
                  {previewLogs.length === 0 ? (
                    <span style={{ color: 'var(--yaru-text-dim)' }}>Aguardando console.log / erros do preview...</span>
                  ) : (
                    previewLogs.map((l, idx) => (
                      <div key={idx} style={{ color: l.level === 'error' ? '#FCA5A5' : l.level === 'warn' ? '#FCD34D' : '#93C5FD', marginBottom: 2 }}>
                        [{l.time}] [{l.level.toUpperCase()}] {l.msg}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'git' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  className="yaru-input mono"
                  style={{ flex: 1, minWidth: 160, fontSize: 13 }}
                  value={selectedRepo}
                  onChange={(e) => {
                    setSelectedRepo(e.target.value);
                    setSelectedCommitHash('WORKING');
                  }}
                >
                  {gitRepos.length === 0 ? (
                    <option value="">Nenhum repositório Git no VFS</option>
                  ) : (
                    gitRepos.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))
                  )}
                </select>
                {gitRepos.length === 0 && (
                  <button
                    type="button"
                    className="yaru-btn primary"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      const target = '/home/ubuntu/Projetos';
                      const res = runGitCommand(['init'], vfs, target, 'dev');
                      setVfs(res.vfs);
                      setSelectedRepo(target);
                      setGitOutput(res.output);
                    }}
                  >
                    git init ~/Projetos
                  </button>
                )}
              </div>

              {gitState && (
                <>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
                    <span className="yaru-pill"><GitBranch size={12} /> {gitState.branch}</span>
                    {Object.keys(gitState.branches).map((br) => (
                      <button
                        key={br}
                        type="button"
                        className={`yaru-btn ${br === gitState.branch ? 'primary' : ''}`}
                        style={{ padding: '4px 8px', fontSize: 11.5 }}
                        onClick={() => {
                          if (!selectedRepo || br === gitState.branch) return;
                          const res = runGitCommand(['checkout', br], vfs, selectedRepo, 'dev');
                          setVfs(res.vfs);
                          setGitOutput(res.output);
                        }}
                      >
                        {br}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="yaru-input"
                      style={{ flex: 1, fontSize: 14 }}
                      value={commitMsg}
                      onChange={(e) => setCommitMsg(e.target.value)}
                      placeholder="Mensagem do commit (add . + commit)..."
                    />
                    <button
                      type="button"
                      className="yaru-btn primary"
                      style={{ fontSize: 12 }}
                      onClick={() => {
                        if (!selectedRepo || !commitMsg.trim()) return;
                        const added = runGitCommand(['add', '.'], vfs, selectedRepo, 'dev');
                        const committed = runGitCommand(['commit', '-m', commitMsg.trim()], added.vfs, selectedRepo, 'dev');
                        setVfs(committed.vfs);
                        setGitOutput(committed.output);
                        setCommitMsg('');
                        showToast('Commit salvo no histórico!');
                      }}
                    >
                      Commit
                    </button>
                  </div>
                </>
              )}
              {gitOutput && (
                <div className="mono" style={{ fontSize: 11.5, background: '#0B0B10', padding: 6, borderRadius: 8, whiteSpace: 'pre-wrap' }}>
                  {gitOutput}
                </div>
              )}
            </div>

            {gitState && (
              <>
                <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>Histórico Visual</strong>
                  <button
                    type="button"
                    className={`yaru-btn ${selectedCommitHash === 'WORKING' ? 'primary' : ''}`}
                    style={{ justifyContent: 'space-between', fontSize: 12 }}
                    onClick={() => setSelectedCommitHash('WORKING')}
                  >
                    <span>Alterações Atuais (Working Tree vs HEAD)</span>
                    <span className="mono">HEAD</span>
                  </button>
                  {[...gitState.commits].reverse().slice(0, 12).map((c) => (
                    <button
                      key={c.hash}
                      type="button"
                      className={`yaru-btn ${selectedCommitHash === c.hash ? 'primary' : ''}`}
                      style={{ justifyContent: 'space-between', textAlign: 'left', fontSize: 12 }}
                      onClick={() => setSelectedCommitHash(c.hash)}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.message}
                      </span>
                      <span className="mono" style={{ fontSize: 11, opacity: 0.8 }}>{c.hash.slice(0, 7)}</span>
                    </button>
                  ))}
                </div>

                <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>Diff ({selectedCommitHash === 'WORKING' ? 'Working Tree' : selectedCommitHash.slice(0, 7)})</strong>
                  {gitVisualDiff.length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>Nenhuma diferença encontrada.</span>
                  ) : (
                    gitVisualDiff.map((item) => (
                      <div key={item.file} style={{ background: '#0B0B10', borderRadius: 8, padding: 8 }}>
                        <div className="mono" style={{ fontSize: 12, color: '#93C5FD', marginBottom: 4 }}>{item.file}</div>
                        <div className="mono" style={{ fontSize: 11, maxHeight: 160, overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                          {item.lines.map((line, i) => (
                            <div
                              key={i}
                              style={{
                                background: line.type === 'add' ? 'rgba(34,197,94,0.18)' : line.type === 'remove' ? 'rgba(239,68,68,0.18)' : 'transparent',
                                color: line.type === 'add' ? '#86EFAC' : line.type === 'remove' ? '#FCA5A5' : '#9CA3AF',
                                padding: '0 4px',
                              }}
                            >
                              {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '} {line.text}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'diff' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Comparador de Arquivos (Diff)</strong>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <select
                  className="yaru-input mono"
                  style={{ fontSize: 12 }}
                  value={diffFileA}
                  onChange={(e) => {
                    setDiffFileA(e.target.value);
                    const c = readFile(vfs, e.target.value);
                    if (c !== null) setDiffTextA(c);
                  }}
                >
                  <option value="">Carregar Arquivo A...</option>
                  {allVfsFiles.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <select
                  className="yaru-input mono"
                  style={{ fontSize: 12 }}
                  value={diffFileB}
                  onChange={(e) => {
                    setDiffFileB(e.target.value);
                    const c = readFile(vfs, e.target.value);
                    if (c !== null) setDiffTextB(c);
                  }}
                >
                  <option value="">Carregar Arquivo B...</option>
                  {allVfsFiles.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <textarea className="yaru-input mono" rows={4} style={{ fontSize: 12 }} value={diffTextA} onChange={(e) => setDiffTextA(e.target.value)} />
                <textarea className="yaru-input mono" rows={4} style={{ fontSize: 12 }} value={diffTextB} onChange={(e) => setDiffTextB(e.target.value)} />
              </div>
              <div className="mono" style={{ background: '#0B0B10', borderRadius: 8, padding: 8, maxHeight: 160, overflowY: 'auto', fontSize: 11.5 }}>
                {fileDiffLines.map((line, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: line.type === 'add' ? 'rgba(34,197,94,0.18)' : line.type === 'remove' ? 'rgba(239,68,68,0.18)' : 'transparent',
                      color: line.type === 'add' ? '#86EFAC' : line.type === 'remove' ? '#FCA5A5' : '#9CA3AF',
                      padding: '1px 4px',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '} {line.text}
                  </div>
                ))}
              </div>
            </div>

            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Conversor JSON ⇄ YAML ⇄ CSV</strong>
              <textarea
                className="yaru-input mono"
                rows={5}
                style={{ fontSize: 13 }}
                value={convInput}
                onChange={(e) => setConvInput(e.target.value)}
                placeholder="Cole JSON ou YAML aqui..."
              />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="yaru-btn primary"
                  style={{ fontSize: 12 }}
                  onClick={() => {
                    try {
                      setConvOutput(jsonToYaml(JSON.parse(convInput)));
                    } catch (err) {
                      setConvOutput(`Erro JSON: ${err instanceof Error ? err.message : String(err)}`);
                    }
                  }}
                >
                  JSON → YAML
                </button>
                <button
                  type="button"
                  className="yaru-btn primary"
                  style={{ fontSize: 12 }}
                  onClick={() => {
                    try {
                      setConvOutput(JSON.stringify(yamlToJson(convInput), null, 2));
                    } catch (err) {
                      setConvOutput(`Erro YAML: ${err instanceof Error ? err.message : String(err)}`);
                    }
                  }}
                >
                  YAML → JSON
                </button>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ fontSize: 12 }}
                  onClick={() => {
                    try {
                      setConvOutput(jsonToCsv(JSON.parse(convInput)));
                    } catch (err) {
                      setConvOutput(`Erro JSON: ${err instanceof Error ? err.message : String(err)}`);
                    }
                  }}
                >
                  JSON → CSV
                </button>
                {convOutput && (
                  <button
                    type="button"
                    className="yaru-btn"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      navigator.clipboard?.writeText(convOutput).catch(() => {});
                      showToast('Convertido copiado!');
                    }}
                  >
                    <Copy size={13} /> Copiar
                  </button>
                )}
              </div>
              {convOutput && (
                <pre className="mono" style={{ margin: 0, background: '#0B0B10', padding: 8, borderRadius: 8, fontSize: 12, whiteSpace: 'pre-wrap', maxHeight: 160, overflowY: 'auto' }}>
                  {convOutput}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
