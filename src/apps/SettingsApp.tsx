import { Cpu, Info, Lock, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import { useState } from 'react';
import { UbuntuEmblem } from '../components/UbuntuEmblem';
import { useUbuntu, YARU_ACCENTS } from '../os/useUbuntuStore';
import { ISO_DATA } from '../os/vfs';

export function SettingsApp() {
  const { settings, updateSettings, resetFileSystem, rebootSystem, openApp } = useUbuntu();
  const [pinInput, setPinInput] = useState('');
  const [notice, setNotice] = useState('');

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {notice && (
        <div
          style={{
            padding: 8,
            borderRadius: 10,
            background: 'rgba(16, 185, 129, 0.2)',
            color: '#6EE7B7',
            fontSize: 12.5,
            textAlign: 'center',
          }}
        >
          {notice}
        </div>
      )}

      {/* Aparência & Tema Yaru */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
          <Palette size={16} color="var(--yaru-accent)" /> Aparência Yaru 26.04
        </strong>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`yaru-btn ${settings.theme === 'dark' ? 'primary' : ''}`}
            style={{ flex: 1 }}
            onClick={() => updateSettings({ theme: 'dark' })}
          >
            <Moon size={14} /> Escuro (Yaru Dark)
          </button>
          <button
            type="button"
            className={`yaru-btn ${settings.theme === 'light' ? 'primary' : ''}`}
            style={{ flex: 1 }}
            onClick={() => updateSettings({ theme: 'light' })}
          >
            <Sun size={14} /> Claro (Yaru Light)
          </button>
        </div>

        <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>Cor de destaque do sistema:</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {YARU_ACCENTS.map((acc) => (
            <button
              key={acc.color}
              type="button"
              title={acc.name}
              onClick={() => updateSettings({ accentColor: acc.color })}
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: acc.color,
                border:
                  settings.accentColor === acc.color
                    ? '3px solid var(--yaru-text)'
                    : '2px solid transparent',
              }}
            />
          ))}
        </div>

        <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>
          Papéis de parede (incluindo os extraídos da ISO):
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {ISO_DATA.wallpapers.map((wp) => (
            <button
              key={wp.id}
              type="button"
              onClick={() => updateSettings({ wallpaperId: wp.id, customWallpaperSrc: null })}
              style={{
                height: 70,
                borderRadius: 10,
                border:
                  settings.wallpaperId === wp.id
                    ? '2.5px solid var(--yaru-accent)'
                    : '1px solid var(--yaru-border)',
                backgroundImage: `url("${wp.src}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                display: 'flex',
                alignItems: 'flex-end',
                padding: 4,
              }}
            >
              <span
                style={{
                  fontSize: 9.5,
                  color: '#fff',
                  background: 'rgba(0,0,0,0.6)',
                  padding: '1px 4px',
                  borderRadius: 4,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  width: '100%',
                }}
              >
                {wp.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Usuário & Bloqueio */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
          <Lock size={16} color="var(--yaru-accent)" /> Usuário & Segurança
        </strong>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', marginBottom: 3 }}>Usuário</div>
            <input
              className="yaru-input"
              value={settings.userName}
              onChange={(e) => updateSettings({ userName: e.target.value || 'ubuntu' })}
            />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--yaru-text-dim)', marginBottom: 3 }}>Hostname</div>
            <input
              className="yaru-input"
              value={settings.hostname}
              onChange={(e) => updateSettings({ hostname: e.target.value || 'ubuntu-iphone' })}
            />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <input
            className="yaru-input"
            type="password"
            inputMode="numeric"
            placeholder="Definir senha da tela de bloqueio"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
          />
          <button
            type="button"
            className="yaru-btn primary"
            onClick={() => {
              updateSettings({ lockPin: pinInput.trim() || null });
              setPinInput('');
              setNotice(pinInput.trim() ? 'Senha GDM definida!' : 'Bloqueio sem senha ativado.');
            }}
          >
            Salvar
          </button>
        </div>
      </div>

      {/* Compiladores & Boot GRUB */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
          <Cpu size={16} color="var(--yaru-accent)" /> Compiladores (25+ Linguagens) & GRUB
        </strong>
        <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>
          Modo de execução de código:
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[
            { id: 'auto' as const, label: 'Auto (Local + Linux Real)' },
            { id: 'cloud' as const, label: 'Linux Real (25 Linguagens)' },
            { id: 'local' as const, label: 'Somente Offline' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`yaru-btn ${settings.compilerMode === opt.id ? 'primary' : ''}`}
              style={{ flex: 1, fontSize: 11.5 }}
              onClick={() => updateSettings({ compilerMode: opt.id })}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', marginTop: 2 }}>
          Servidor Linux próprio opcional (Piston / PC local):
        </div>
        <input
          className="yaru-input mono"
          value={settings.customCompilerUrl}
          onChange={(e) => updateSettings({ customCompilerUrl: e.target.value })}
          placeholder="Opcional: http://192.168.1.10:2000/api/v2/execute"
          autoCapitalize="off"
          autoCorrect="off"
          style={{ fontSize: 16 }}
        />

        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button
            type="button"
            className={`yaru-btn ${settings.showGrubMenu ? 'primary' : ''}`}
            style={{ flex: 1, fontSize: 12 }}
            onClick={() => updateSettings({ showGrubMenu: !settings.showGrubMenu })}
          >
            Menu GRUB ao iniciar: {settings.showGrubMenu ? 'Ativo' : 'Desativado'}
          </button>
          <button
            type="button"
            className="yaru-btn"
            style={{ fontSize: 12 }}
            onClick={rebootSystem}
          >
            Abrir Menu GRUB Agora
          </button>
        </div>

        <button
          type="button"
          className="yaru-btn primary"
          style={{ fontSize: 12 }}
          onClick={() => openApp('installer')}
        >
          Abrir Assistente de Instalação do Ubuntu 26.04
        </button>
      </div>

      {/* Sobre Real da ISO */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <UbuntuEmblem size={48} />
          <div>
            <strong style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Info size={14} color="var(--yaru-accent)" /> Ubuntu 26.04.1 LTS
            </strong>
            <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>
              Codinome: {ISO_DATA.codename}
            </div>
          </div>
        </div>
        <div className="mono" style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', lineHeight: 1.55 }}>
          <div>ISO Base: {ISO_DATA.sourceIso} ({ISO_DATA.isoSizeMB} MB)</div>
          <div>GNOME Shell: {ISO_DATA.gnomeVersion} • Yaru: {ISO_DATA.yaruVersion}</div>
          <div>Kernel Base: {ISO_DATA.kernelVersion}</div>
          <div>Bash: {ISO_DATA.bashVersion} • Python: {ISO_DATA.pythonVersion} • glibc: {ISO_DATA.glibcVersion}</div>
          <div>SquashFS Inodes: {ISO_DATA.squashfsInodes.toLocaleString('pt-BR')} • Pacotes: {ISO_DATA.totalPackages}</div>
        </div>
        <button
          type="button"
          className="yaru-btn"
          onClick={() => {
            if (window.confirm('Restaurar /home/ubuntu e /etc ao estado inicial extraído da ISO?')) {
              resetFileSystem();
              setNotice('Sistema de arquivos restaurado.');
            }
          }}
        >
          <RotateCcw size={14} /> Restaurar Sistema de Arquivos Padrão
        </button>
      </div>
    </div>
  );
}
