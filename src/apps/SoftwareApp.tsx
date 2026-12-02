import { Check, Code2, Cpu, Download, ExternalLink, Package, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { ISO_DATA } from '../os/vfs';

const TOOLCHAIN_PACKAGES = [
  { pkg: 'build-essential', label: 'C / C++ (GCC 13.2)' },
  { pkg: 'python3-full', label: 'Python 3.14' },
  { pkg: 'nodejs', label: 'Node.js 20 + TS' },
  { pkg: 'openjdk-22-jdk', label: 'Java OpenJDK 22' },
  { pkg: 'golang', label: 'Go 1.27' },
  { pkg: 'rustc', label: 'Rust 1.100' },
  { pkg: 'mono-complete', label: 'C# (.NET/Mono)' },
  { pkg: 'php', label: 'PHP 8.3' },
  { pkg: 'ruby', label: 'Ruby 4.0' },
  { pkg: 'sqlite3', label: 'SQLite 3.46' },
  { pkg: 'lua5.4', label: 'Lua 5.4' },
  { pkg: 'swift', label: 'Swift 6.0' },
];

export function SoftwareApp() {
  const {
    installedExtra,
    setInstalledExtra,
    isVsCodeInstalled,
    installVsCode,
    uninstallVsCode,
    openApp,
  } = useUbuntu();
  const [query, setQuery] = useState('');
  const [customPkg, setCustomPkg] = useState('');
  const [installingCode, setInstallingCode] = useState(false);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? ISO_DATA.packages.filter((p) => p.name.toLowerCase().includes(q))
      : ISO_DATA.packages;
    return list.slice(0, 60);
  }, [query]);

  const handleInstallVsCode = () => {
    if (installingCode) return;
    setInstallingCode(true);
    window.setTimeout(() => {
      installVsCode();
      setInstallingCode(false);
    }, 450);
  };

  const otherExtras = installedExtra.filter((p) => p !== 'code' && p !== 'vscode');

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <div style={{ position: 'relative' }}>
        <Search
          size={16}
          color="var(--yaru-text-dim)"
          style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
        />
        <input
          className="yaru-input"
          style={{ paddingLeft: 34 }}
          placeholder={`Buscar nos ${ISO_DATA.totalPackages} pacotes reais da ISO...`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Card em Destaque: Visual Studio Code instalável */}
      <div
        className="yaru-card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          border: '1px solid rgba(0, 122, 204, 0.45)',
          background: 'linear-gradient(135deg, rgba(0,122,204,0.16), rgba(30,30,36,0.92))',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #0098FF, #007ACC)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Code2 size={22} color="#fff" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: '#fff' }}>Visual Studio Code</div>
              <div className="mono" style={{ fontSize: 11, color: '#93C5FD' }}>
                code • 1.109.0-ubuntu26.04 (Mobile IDE)
              </div>
            </div>
          </div>

          {isVsCodeInstalled ? (
            <span
              style={{
                fontSize: 11.5,
                color: '#4ADE80',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              <Check size={13} /> Instalado
            </span>
          ) : null}
        </div>

        <div style={{ fontSize: 12, color: '#D1D5DB', lineHeight: 1.4 }}>
          IDE completa com Explorador de arquivos, múltiplas abas, terminal integrado, Python, JS/Node e preview HTML5.
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {!isVsCodeInstalled ? (
            <button
              type="button"
              className="yaru-btn"
              onClick={handleInstallVsCode}
              disabled={installingCode}
              style={{
                flex: 1,
                background: '#007ACC',
                color: '#fff',
                border: 'none',
                fontWeight: 700,
              }}
            >
              <Download size={14} />
              {installingCode ? 'Instalando pacote code...' : 'Instalar VS Code'}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="yaru-btn"
                onClick={() => openApp('vscode')}
                style={{
                  flex: 1,
                  background: '#007ACC',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 700,
                }}
              >
                <ExternalLink size={14} /> Abrir VS Code
              </button>
              <button type="button" className="yaru-btn" onClick={uninstallVsCode}>
                <Trash2 size={13} color="#EF4444" /> Remover
              </button>
            </>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const raw = customPkg.trim();
          const name = ['vscode', 'visual-studio-code'].includes(raw.toLowerCase()) ? 'code' : raw;
          if (!name || installedExtra.includes(name)) return;
          setInstalledExtra((prev) => [name, ...prev]);
          setCustomPkg('');
        }}
        style={{ display: 'flex', gap: 6 }}
      >
        <input
          className="yaru-input"
          placeholder="apt install pacote extra (ex: code, htop, neovim, git)"
          value={customPkg}
          onChange={(e) => setCustomPkg(e.target.value)}
        />
        <button type="submit" className="yaru-btn primary">
          <Plus size={14} /> APT
        </button>
      </form>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {/* Compiladores & Linguagens (APT) */}
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
            <Cpu size={15} color="var(--yaru-accent)" /> Compiladores & Linguagens (APT)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {TOOLCHAIN_PACKAGES.map((tc) => {
              const active =
                installedExtra.includes(tc.pkg) ||
                ISO_DATA.packages.some((p) => p.name === tc.pkg);
              return (
                <button
                  key={tc.pkg}
                  type="button"
                  className={`yaru-btn ${active ? 'primary' : ''}`}
                  style={{ padding: '4px 8px', fontSize: 11.5 }}
                  onClick={() => {
                    if (!installedExtra.includes(tc.pkg)) {
                      setInstalledExtra((prev) => [tc.pkg, ...prev]);
                    }
                  }}
                >
                  {active ? <Check size={12} /> : <Download size={12} />}
                  {tc.label}
                </button>
              );
            })}
          </div>
        </div>

        {otherExtras.map((pkgName) => (
          <div
            key={`extra_${pkgName}`}
            className="yaru-card"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <div>
              <strong style={{ fontSize: 13.5 }}>{pkgName}</strong>
              <div style={{ fontSize: 11.5, color: '#22C55E' }}>Instalado via APT Mobile</div>
            </div>
            <button
              type="button"
              className="yaru-btn"
              onClick={() => setInstalledExtra((p) => p.filter((x) => x !== pkgName))}
            >
              <Trash2 size={13} color="#EF4444" /> Remover
            </button>
          </div>
        ))}

        {results.map((pkg) => (
          <div
            key={pkg.name}
            className="yaru-card"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
              <Package size={18} color="var(--yaru-accent)" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {pkg.name}
                </div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--yaru-text-dim)' }}>
                  v{pkg.version}
                </div>
              </div>
            </div>
            <span
              style={{
                fontSize: 11,
                color: '#22C55E',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                flexShrink: 0,
              }}
            >
              <Check size={12} /> Na ISO
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
