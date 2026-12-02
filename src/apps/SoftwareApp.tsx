import { Check, Package, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';
import { ISO_DATA } from '../os/vfs';

export function SoftwareApp() {
  const { installedExtra, setInstalledExtra } = useUbuntu();
  const [query, setQuery] = useState('');
  const [customPkg, setCustomPkg] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? ISO_DATA.packages.filter((p) => p.name.toLowerCase().includes(q))
      : ISO_DATA.packages;
    return list.slice(0, 60);
  }, [query]);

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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const name = customPkg.trim();
          if (!name || installedExtra.includes(name)) return;
          setInstalledExtra((prev) => [name, ...prev]);
          setCustomPkg('');
        }}
        style={{ display: 'flex', gap: 6 }}
      >
        <input
          className="yaru-input"
          placeholder="apt install pacote extra (ex: htop, neovim, git)"
          value={customPkg}
          onChange={(e) => setCustomPkg(e.target.value)}
        />
        <button type="submit" className="yaru-btn primary">
          <Plus size={14} /> APT
        </button>
      </form>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {installedExtra.map((pkgName) => (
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
