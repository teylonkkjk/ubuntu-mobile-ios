import {
  BookOpen,
  Bot,
  Box,
  Camera,
  Check,
  Clock,
  CloudSun,
  Code2,
  Compass,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Gamepad2,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  ListChecks,
  Monitor,
  Music,
  Network,
  Package,
  Palette,
  Pin,
  Plus,
  QrCode,
  Search,
  Send,
  Server,
  Shield,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { APP_STORE_CATALOG, normalizeAppUrl } from '../os/appStoreCatalog';
import type { CustomAppCategory } from '../os/types';
import { useUbuntu } from '../os/useUbuntuStore';
import { findNodes, ISO_DATA, writeFile } from '../os/vfs';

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

type StoreTab = 'apps' | 'featured' | 'dev' | 'system' | 'iso';

const CUSTOM_APP_COLORS = [
  'linear-gradient(135deg, #2563EB, #06B6D4)',
  'linear-gradient(135deg, #E95420, #77216F)',
  'linear-gradient(135deg, #16A34A, #15803D)',
  'linear-gradient(135deg, #DC2626, #991B1B)',
  'linear-gradient(135deg, #9333EA, #581C87)',
  'linear-gradient(135deg, #F59E0B, #B45309)',
  'linear-gradient(135deg, #EC4899, #9D174D)',
  'linear-gradient(135deg, #1E293B, #0F172A)',
];

const CUSTOM_APP_EMOJIS = ['🌐', '🚀', '💬', '▶️', '🎧', '🧠', '🛒', '🎮', '📄', '💻', '📸', '⚡'];

export function SoftwareApp() {
  const {
    vfs,
    setVfs,
    installedExtra,
    setInstalledExtra,
    isVsCodeInstalled,
    installVsCode,
    uninstallVsCode,
    openApp,
    settings,
    customApps,
    installCustomApp,
    uninstallCustomApp,
    togglePinCustomApp,
    launchCustomApp,
  } = useUbuntu();
  const [query, setQuery] = useState('');
  const [customPkg, setCustomPkg] = useState('');
  const [activeTab, setActiveTab] = useState<StoreTab>('apps');
  const [aptStatus, setAptStatus] = useState<string | null>(null);
  const [installingCode, setInstallingCode] = useState(false);

  // Construtor Universal de Apps
  const [catFilter, setCatFilter] = useState<'all' | CustomAppCategory>('all');
  const [appKind, setAppKind] = useState<'url' | 'localHtml'>('url');
  const [newAppName, setNewAppName] = useState('');
  const [newAppTarget, setNewAppTarget] = useState('');
  const [newAppEmoji, setNewAppEmoji] = useState('🚀');
  const [newAppColor, setNewAppColor] = useState(CUSTOM_APP_COLORS[0]);
  const [newAppMode, setNewAppMode] = useState<'native' | 'embed'>('native');

  const localHtmlPaths = useMemo(
    () => findNodes(vfs, '/home/ubuntu', '*.html').concat(findNodes(vfs, '/home/ubuntu', '*.htm')),
    [vfs],
  );

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return APP_STORE_CATALOG.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [query, catFilter]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? ISO_DATA.packages.filter((p) => p.name.toLowerCase().includes(q))
      : ISO_DATA.packages;
    return list.slice(0, 60);
  }, [query]);

  const installWithProgress = (pkgName: string, onDone?: () => void) => {
    setAptStatus(`Baixando ${pkgName} (archive.ubuntu.com/resolute)...`);
    window.setTimeout(() => {
      setAptStatus(`Desempacotando e configurando ${pkgName}...`);
      window.setTimeout(() => {
        if (pkgName === 'code') {
          installVsCode();
        } else {
          setInstalledExtra((prev) => (prev.includes(pkgName) ? prev : [pkgName, ...prev]));
        }
        onDone?.();
        setAptStatus(`${pkgName} instalado com sucesso via APT!`);
        window.setTimeout(() => setAptStatus(null), 1800);
      }, 280);
    }, 260);
  };

  const handleInstallVsCode = () => {
    if (installingCode) return;
    setInstallingCode(true);
    installWithProgress('code', () => setInstallingCode(false));
  };

  const otherExtras = installedExtra.filter((p) => p !== 'code' && p !== 'vscode');

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 9 }}>
      <div style={{ position: 'relative' }}>
        <Search
          size={16}
          color="var(--yaru-text-dim)"
          style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
        />
        <input
          className="yaru-input"
          style={{ paddingLeft: 34, fontSize: 16 }}
          placeholder={`Buscar nos ${APP_STORE_CATALOG.length} Web Apps ou ${ISO_DATA.totalPackages} pacotes ISO...`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
      </div>

      {/* Categorias da Central Ubuntu */}
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'apps' as const, label: `Instalar Apps (${APP_STORE_CATALOG.length}+)` },
          { id: 'featured' as const, label: 'Destaques' },
          { id: 'dev' as const, label: 'Desenvolvimento' },
          { id: 'system' as const, label: 'Internet & Sistema' },
          { id: 'iso' as const, label: `ISO (${ISO_DATA.totalPackages})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`yaru-btn ${activeTab === tab.id ? 'primary' : ''}`}
            style={{ padding: '5px 10px', fontSize: 12, flexShrink: 0 }}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {aptStatus && (
        <div
          className="mono"
          style={{
            padding: '7px 10px',
            borderRadius: 8,
            background: '#1E293B',
            color: '#93C5FD',
            fontSize: 11.5,
            border: '1px solid #3B82F6',
          }}
        >
          {aptStatus}
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* Aba Universal: Instalar Qualquer App */}
        {activeTab === 'apps' && (
          <>
            <form
              className="yaru-card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                border: '1px solid rgba(56,189,248,0.4)',
                background: 'linear-gradient(135deg, rgba(37,99,235,0.16), rgba(24,24,30,0.94))',
              }}
              onSubmit={(e) => {
                e.preventDefault();
                const name = newAppName.trim();
                const rawTarget = newAppTarget.trim();
                if (!name || !rawTarget) return;
                if (appKind === 'localHtml') {
                  const path = rawTarget.startsWith('/') ? rawTarget : `/home/ubuntu/Projetos/${rawTarget.replace(/\.html?$/i, '')}.html`;
                  if (!localHtmlPaths.includes(path)) {
                    const starter = `<!DOCTYPE html><html><body style="font-family:sans-serif;background:#111827;color:#fff;padding:24px"><h1>${name}</h1><p>App HTML criado no Ubuntu 26.04 Mobile.</p></body></html>`;
                    setVfs((prev) => writeFile(prev, path, starter, false));
                  }
                  installCustomApp({
                    name,
                    description: `App HTML local (${path})`,
                    category: 'local',
                    kind: 'localHtml',
                    target: path,
                    openMode: 'embed',
                    color: newAppColor,
                    emoji: newAppEmoji,
                  });
                } else {
                  const target = normalizeAppUrl(rawTarget);
                  installCustomApp({
                    name,
                    description: target,
                    category: 'tools',
                    kind: 'url',
                    target,
                    openMode: newAppMode,
                    color: newAppColor,
                    emoji: newAppEmoji,
                  });
                }
                setNewAppName('');
                setNewAppTarget('');
              }}
            >
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
                <Sparkles size={15} color="#38BDF8" /> Instalar Qualquer App Personalizado
              </strong>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`yaru-btn ${appKind === 'url' ? 'primary' : ''}`}
                  style={{ flex: 1, fontSize: 11.5, padding: '5px 8px' }}
                  onClick={() => setAppKind('url')}
                >
                  Site / PWA / Esquema URL
                </button>
                <button
                  type="button"
                  className={`yaru-btn ${appKind === 'localHtml' ? 'primary' : ''}`}
                  style={{ flex: 1, fontSize: 11.5, padding: '5px 8px' }}
                  onClick={() => setAppKind('localHtml')}
                >
                  App HTML Local
                </button>
              </div>

              <input
                className="yaru-input"
                style={{ fontSize: 16 }}
                placeholder="Nome do App (ex: Meu Painel, Instagram, Jogo)"
                value={newAppName}
                onChange={(e) => setNewAppName(e.target.value)}
              />

              {appKind === 'url' ? (
                <>
                  <input
                    className="yaru-input"
                    style={{ fontSize: 16 }}
                    placeholder="URL ou scheme (ex: https://globo.com ou whatsapp://)"
                    value={newAppTarget}
                    onChange={(e) => setNewAppTarget(e.target.value)}
                    autoCapitalize="off"
                    autoCorrect="off"
                  />
                  <select
                    className="yaru-input"
                    style={{ fontSize: 16 }}
                    value={newAppMode}
                    onChange={(e) => setNewAppMode(e.target.value as 'native' | 'embed')}
                  >
                    <option value="native">Motor Nativo iOS (Recomendado — abre 100% dos sites)</option>
                    <option value="embed">Janela Interna Ubuntu (Embed)</option>
                  </select>
                </>
              ) : (
                <>
                  <input
                    className="yaru-input mono"
                    style={{ fontSize: 16 }}
                    placeholder="Caminho ou novo nome (ex: /home/ubuntu/Projetos/app.html)"
                    value={newAppTarget}
                    onChange={(e) => setNewAppTarget(e.target.value)}
                    autoCapitalize="off"
                  />
                  {localHtmlPaths.length > 0 && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {localHtmlPaths.map((fp) => (
                        <button
                          key={fp}
                          type="button"
                          className="yaru-btn mono"
                          style={{ padding: '3px 7px', fontSize: 10.5 }}
                          onClick={() => setNewAppTarget(fp)}
                        >
                          {fp.split('/').pop()}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}

              <div style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 2 }}>
                {CUSTOM_APP_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    className={`yaru-btn ${newAppEmoji === em ? 'primary' : ''}`}
                    style={{ padding: '4px 8px', fontSize: 16, flexShrink: 0 }}
                    onClick={() => setNewAppEmoji(em)}
                  >
                    {em}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {CUSTOM_APP_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewAppColor(c)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      background: c,
                      border: newAppColor === c ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)',
                      flexShrink: 0,
                    }}
                  />
                ))}
              </div>

              <button type="submit" className="yaru-btn primary">
                <Plus size={14} /> Instalar no Desktop Ubuntu
              </button>
            </form>

            {customApps.length > 0 && (
              <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <strong style={{ fontSize: 13 }}>Meus Apps Instalados ({customApps.length})</strong>
                {customApps.map((app) => (
                  <div
                    key={app.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 8px',
                      borderRadius: 10,
                      background: 'var(--yaru-surface-elevated)',
                    }}
                  >
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1, cursor: 'pointer' }}
                      onClick={() => launchCustomApp(app)}
                    >
                      <div style={{ width: 32, height: 32, borderRadius: 9, background: app.color, display: 'grid', placeItems: 'center', fontSize: 17, flexShrink: 0 }}>
                        {app.emoji}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{app.name}</div>
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--yaru-text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {app.target}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="yaru-btn primary"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => launchCustomApp(app)}
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        className={`yaru-btn ${app.pinnedToDock ? 'primary' : ''}`}
                        style={{ padding: '4px 7px' }}
                        onClick={() => togglePinCustomApp(app.id)}
                        title="Fixar/Desafixar Dock"
                      >
                        <Pin size={12} />
                      </button>
                      <button
                        type="button"
                        className="yaru-btn"
                        style={{ padding: '4px 7px' }}
                        onClick={() => uninstallCustomApp(app.id)}
                      >
                        <Trash2 size={12} color="#EF4444" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: 5, overflowX: 'auto', flexShrink: 0 }}>
              {[
                { id: 'all' as const, label: 'Todos' },
                { id: 'social' as const, label: 'Redes & Chat' },
                { id: 'media' as const, label: 'Vídeo & Música' },
                { id: 'ai' as const, label: 'IA & Docs' },
                { id: 'dev' as const, label: 'Dev & Design' },
                { id: 'shop' as const, label: 'Compras' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`yaru-btn ${catFilter === c.id ? 'primary' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 11.5, flexShrink: 0 }}
                  onClick={() => setCatFilter(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {filteredCatalog.map((item) => {
              const existing = customApps.find(
                (a) => a.target.toLowerCase() === item.target.toLowerCase(),
              );
              return (
                <div
                  key={item.slug}
                  className="yaru-card"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 10,
                        background: item.color,
                        display: 'grid',
                        placeItems: 'center',
                        fontSize: 20,
                        flexShrink: 0,
                      }}
                    >
                      {item.emoji}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ fontSize: 13.5 }}>{item.name}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>{item.description}</div>
                    </div>
                  </div>

                  {existing ? (
                    <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="yaru-btn primary"
                        style={{ padding: '5px 9px', fontSize: 11.5 }}
                        onClick={() => launchCustomApp(existing)}
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        className="yaru-btn"
                        style={{ padding: '5px 8px' }}
                        onClick={() => uninstallCustomApp(existing.id)}
                      >
                        <Trash2 size={13} color="#EF4444" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="yaru-btn primary"
                      style={{ flexShrink: 0, fontSize: 12 }}
                      onClick={() =>
                        installCustomApp({
                          name: item.name,
                          description: item.description,
                          category: item.category,
                          kind: 'url',
                          target: item.target,
                          openMode: item.openMode || 'native',
                          color: item.color,
                          emoji: item.emoji,
                        })
                      }
                    >
                      <Download size={13} /> Instalar
                    </button>
                  )}
                </div>
              );
            })}
          </>
        )}

        {/* Card VS Code */}
        {(activeTab === 'featured' || activeTab === 'dev') && (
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
                <span style={{ fontSize: 11.5, color: '#4ADE80', display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, flexShrink: 0 }}>
                  <Check size={13} /> Instalado
                </span>
              ) : null}
            </div>

            <div style={{ fontSize: 12, color: '#D1D5DB', lineHeight: 1.4 }}>
              IDE completa com Explorador, múltiplas abas, terminal integrado, entrada stdin e execução de 25+ linguagens.
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {!isVsCodeInstalled ? (
                <button
                  type="button"
                  className="yaru-btn"
                  onClick={handleInstallVsCode}
                  disabled={installingCode}
                  style={{ flex: 1, background: '#007ACC', color: '#fff', border: 'none', fontWeight: 700 }}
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
                    style={{ flex: 1, background: '#007ACC', color: '#fff', border: 'none', fontWeight: 700 }}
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
        )}

        {/* Card Firefox & Instalador Ubuntu */}
        {(activeTab === 'featured' || activeTab === 'system') && (
          <>
            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #2563EB, #06B6D4)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Compass size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Chromium Ubuntu</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Navegador Nativo iOS (abre 100% dos sites)</div>
                </div>
              </div>
              <button type="button" className="yaru-btn primary" onClick={() => openApp('firefox')}>
                <ExternalLink size={13} /> Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg, #E95420, #77216F)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <HardDrive size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Instalador do Ubuntu 26.04</strong>
                  <div style={{ fontSize: 11.5, color: settings.isSystemInstalled ? '#22C55E' : '#FBBF24' }}>
                    {settings.isSystemInstalled ? 'Sistema configurado e instalado' : 'Assistente de instalação disponível'}
                  </div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('installer')}>
                Executar
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #16A34A, #15803D)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <BookOpen size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>LibreOffice Docs & Calc</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Writer Markdown + Planilhas CSV com fórmulas</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('docs')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #A855F7, #7E22CE)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <ImageIcon size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Galeria & Leitor PDF</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Fotos do iPhone, PDFs e Wallpapers ISO</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('gallery')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #0F766E, #115E59)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Server size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Cliente SSH Remoto</strong>
                  <div style={{ fontSize: 11.5, color: '#93C5FD' }}>Conecte ao Ubuntu/PC real via ttyd ou HTTP Bridge</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('ssh')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #6366F1, #3730A3)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Monitor size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>PC Remoto (Controlador Notebook)</strong>
                  <div style={{ fontSize: 11.5, color: '#93C5FD' }}>Tela ao vivo, mouse/teclado, energia, WoL e PowerShell</div>
                </div>
              </div>
              <button type="button" className="yaru-btn primary" onClick={() => openApp('remote')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #3B82F6, #1E40AF)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Send size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>API Client (REST)</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>GET, POST, PUT, DELETE estilo Postman/Insomnia</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('rest')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #F97316, #C2410C)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Music size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Player de Mídia</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Áudios MP3/WAV e Vídeos MP4 do aparelho</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('media')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #EC4899, #9D174D)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Palette size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Pintura (Canvas Studio)</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Desenhe, salve PNG e defina como papel de parede</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('paint')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #DC2626, #991B1B)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Shield size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Serviços & Firewall (systemd/ufw)</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Daemons systemd, regras UFW, journalctl e crontab</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('systemd')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #0284C7, #0369A1)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <CloudSun size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Clima Ubuntu</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Previsão do tempo em tempo real para qualquer cidade</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('weather')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #4F46E5, #312E81)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Clock size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Relógio GNOME</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Fusos mundiais, cronômetro, timer e alarmes</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('clock')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #059669, #065F46)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Camera size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Câmera & Gravador de Voz</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Capture fotos e áudios direto no /home/ubuntu</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('camera')}>
                Abrir
              </button>
            </div>

            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #7C3AED, #4C1D95)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Wrench size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>DevTools Linux</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Base64, SHA-256, JSON, JWT, Regex e calculadora chmod</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('devtools')}>
                Abrir
              </button>
            </div>

            <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #10B981, #065F46)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <KeyRound size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Cofre de Senhas (AES-256)</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Armazene senhas e tokens cifrados no aparelho</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('vault')}>Abrir</button>
            </div>

            <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #F59E0B, #B45309)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <ListChecks size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Tarefas & Agenda</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Kanban e lembretes integrados ao Calendário GNOME</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('tasks')}>Abrir</button>
            </div>

            <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #0EA5E9, #1E3A8A)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Database size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>SQLite Studio Visual</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Consultas SQL interativas + importação automática de CSV</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('sqlstudio')}>Abrir</button>
            </div>

            <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #EC4899, #831843)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <QrCode size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>QR Code & Conversor</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Leitor/Gerador QR, conversor PNG/JPG/WebP e PDF</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('converter')}>Abrir</button>
            </div>

            <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #0284C7, #075985)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Box size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Docker & Containers</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Gerencie containers nginx, node, python, postgres e redis</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('docker')}>Abrir</button>
            </div>

            <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #8B5CF6, #4C1D95)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Bot size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>IA Ubuntu (Gemini / Groq / Ollama)</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>Chat e geração de código salvando direto em /home/ubuntu</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('ai')}>Abrir</button>
            </div>

            <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #059669, #064E3B)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Network size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>NetTools (Diagnóstico de Rede)</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>IP público, DNS DoH, medidor de velocidade e scan LAN</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('nettools')}>Abrir</button>
            </div>

            <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'linear-gradient(135deg, #EA580C, #9A3412)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                  <Gamepad2 size={20} color="#fff" />
                </div>
                <div>
                  <strong style={{ fontSize: 14 }}>Jogos Ubuntu Offline</strong>
                  <div style={{ fontSize: 11.5, color: '#22C55E' }}>2048, Snake, Campo Minado e Jogo da Velha</div>
                </div>
              </div>
              <button type="button" className="yaru-btn" onClick={() => openApp('games')}>Abrir</button>
            </div>
          </>
        )}

        {/* Toolchains APT */}
        {(activeTab === 'featured' || activeTab === 'dev') && (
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
                        installWithProgress(tc.pkg);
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
        )}

        {/* APT manual */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const raw = customPkg.trim();
            const name = ['vscode', 'visual-studio-code'].includes(raw.toLowerCase()) ? 'code' : raw;
            if (!name || installedExtra.includes(name)) return;
            setCustomPkg('');
            installWithProgress(name);
          }}
          style={{ display: 'flex', gap: 6 }}
        >
          <input
            className="yaru-input"
            placeholder="apt install pacote extra (ex: code, htop, neovim, git)"
            value={customPkg}
            onChange={(e) => setCustomPkg(e.target.value)}
            style={{ fontSize: 16 }}
          />
          <button type="submit" className="yaru-btn primary">
            <Plus size={14} /> APT
          </button>
        </form>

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

        {(activeTab === 'iso' || activeTab === 'featured') &&
          results.map((pkg) => (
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
              <span style={{ fontSize: 11, color: '#22C55E', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                <Check size={12} /> Na ISO
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
