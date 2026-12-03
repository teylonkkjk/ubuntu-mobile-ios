import { ExternalLink, Pin, RotateCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { openUrlNative } from '../os/nativeBrowser';
import { useUbuntu } from '../os/useUbuntuStore';
import { bundleLocalHtml } from '../os/webBundler';

export function WebAppRunner({ customAppId }: { customAppId?: string }) {
  const { customApps, vfs, openApp, uninstallCustomApp, togglePinCustomApp } = useUbuntu();
  const [reloadKey, setReloadKey] = useState(0);

  const app = customApps.find((a) => a.id === customAppId);
  if (!app) {
    return (
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong>Aplicativo não encontrado ou foi desinstalado.</strong>
        <button type="button" className="yaru-btn primary" onClick={() => openApp('software')}>
          Abrir Central Ubuntu
        </button>
      </div>
    );
  }

  const localHtml = app.kind === 'localHtml' ? bundleLocalHtml(vfs, app.target) || null : null;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          padding: '6px 10px',
          background: 'var(--yaru-surface)',
          borderBottom: '1px solid var(--yaru-border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <span>{app.emoji}</span>
          <strong style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {app.name}
          </strong>
        </div>

        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
          {app.kind === 'url' && (
            <button
              type="button"
              className="yaru-btn primary"
              style={{ padding: '4px 8px', fontSize: 11.5 }}
              onClick={() => void openUrlNative(app.target)}
              title="Abrir no Safari WebView nativo (tela cheia)"
            >
              <ExternalLink size={12} /> Nativo
            </button>
          )}
          <button
            type="button"
            className="yaru-btn"
            style={{ padding: '4px 7px' }}
            onClick={() => setReloadKey((k) => k + 1)}
            title="Recarregar"
          >
            <RotateCw size={12} />
          </button>
          <button
            type="button"
            className={`yaru-btn ${app.pinnedToDock ? 'primary' : ''}`}
            style={{ padding: '4px 7px' }}
            onClick={() => togglePinCustomApp(app.id)}
            title={app.pinnedToDock ? 'Remover do Dock' : 'Fixar no Dock'}
          >
            <Pin size={12} />
          </button>
          <button
            type="button"
            className="yaru-btn"
            style={{ padding: '4px 7px' }}
            onClick={() => uninstallCustomApp(app.id)}
            title="Desinstalar App"
          >
            <Trash2 size={12} color="#F87171" />
          </button>
        </div>
      </div>

      {app.kind === 'localHtml' ? (
        localHtml !== null ? (
          <iframe
            key={reloadKey}
            title={app.name}
            sandbox="allow-scripts allow-forms allow-modals"
            srcDoc={localHtml}
            style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
          />
        ) : (
          <div style={{ padding: 20, color: '#FCA5A5', fontSize: 13 }}>
            Arquivo HTML não encontrado em {app.target}
          </div>
        )
      ) : (
        <>
          <div
            style={{
              padding: '4px 10px',
              background: '#1E293B',
              color: '#93C5FD',
              fontSize: 11,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>Site não carregou nesta janela?</span>
            <button
              type="button"
              className="yaru-btn primary"
              style={{ padding: '2px 8px', fontSize: 11 }}
              onClick={() => void openUrlNative(app.target)}
            >
              Abrir Nativo iOS
            </button>
          </div>
          <iframe
            key={reloadKey}
            title={app.name}
            src={app.target}
            sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
            style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
          />
        </>
      )}
    </div>
  );
}
