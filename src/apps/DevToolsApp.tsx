import { Braces, Check, Copy, Hash, KeyRound, Lock, Palette, Regex } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';

type ToolTab = 'base64' | 'hash' | 'json' | 'jwt' | 'regex' | 'chmod';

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
  const { showToast } = useUbuntu();
  const [tab, setTab] = useState<ToolTab>('base64');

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
      </div>
    </div>
  );
}
