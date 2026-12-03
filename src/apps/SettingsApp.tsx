import { Cloud, Cpu, Download, Info, Lock, Moon, Palette, RotateCcw, Smartphone, Sun, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { UbuntuEmblem } from '../components/UbuntuEmblem';
import {
  downloadEncryptedBackupFromGist,
  loadCloudSyncConfig,
  saveCloudSyncConfig,
  uploadEncryptedBackupToGist,
} from '../os/cloudSync';
import { exportFullSystemBackup, restoreFullSystemBackup } from '../os/fullBackup';
import { getPyodideStatus, preloadPyodide } from '../os/pyodideRunner';
import { useUbuntu, YARU_ACCENTS } from '../os/useUbuntuStore';
import { ISO_DATA } from '../os/vfs';
import { exportFileToIphone } from './FilesApp';

export function SettingsApp() {
  const { settings, updateSettings, vfs, setVfs, resetFileSystem, rebootSystem, openApp, showToast } = useUbuntu();
  const [pinInput, setPinInput] = useState('');
  const [notice, setNotice] = useState('');
  const [pyStatus, setPyStatus] = useState(() => getPyodideStatus());
  const [pyMsg, setPyMsg] = useState('');
  const [cloudCfg, setCloudCfg] = useState(() => loadCloudSyncConfig());
  const [cloudPass, setCloudPass] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveCloudSyncConfig(cloudCfg);
  }, [cloudCfg]);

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
              onChange={(e) => updateSettings({ hostname: e.target.value || 'ubuntu-mobile' })}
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

        <div
          style={{
            padding: 9,
            borderRadius: 10,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--yaru-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
            <strong>Python 3 Real Offline (WebAssembly / Pyodide)</strong>
            <span
              className="mono"
              style={{
                fontSize: 11,
                color: pyStatus === 'ready' ? '#4ADE80' : pyStatus === 'loading' ? '#FBBF24' : '#9CA3AF',
              }}
            >
              {pyStatus === 'ready' ? 'Pronto Offline' : pyStatus === 'loading' ? 'Baixando...' : 'Sob demanda'}
            </span>
          </div>
          {pyMsg && <div style={{ fontSize: 11.5, color: '#93C5FD' }}>{pyMsg}</div>}
          <button
            type="button"
            className="yaru-btn"
            disabled={pyStatus === 'loading' || pyStatus === 'ready'}
            style={{ fontSize: 12 }}
            onClick={async () => {
              setPyStatus('loading');
              const ok = await preloadPyodide((msg) => setPyMsg(msg));
              setPyStatus(ok ? 'ready' : 'error');
              if (ok) showToast('Python 3 WASM pronto offline!');
            }}
          >
            {pyStatus === 'ready'
              ? 'Python 3 WASM Ativo Offline'
              : pyStatus === 'loading'
                ? 'Baixando Pyodide (~10 MB)...'
                : 'Baixar & Ativar Python 3 WASM Offline'}
          </button>
        </div>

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

      {/* Experiência Touch & Fonte */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
          <Smartphone size={16} color="var(--yaru-accent)" /> Experiência Touch & Fonte
        </strong>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>Tamanho da fonte (Terminal / Código)</span>
            <span className="mono">{settings.codeFontSize ?? 13}px</span>
          </div>
          <input
            type="range"
            min={11}
            max={18}
            value={settings.codeFontSize ?? 13}
            onChange={(e) => updateSettings({ codeFontSize: Number(e.target.value) })}
            style={{ width: '100%' }}
          />
        </div>
        <button
          type="button"
          className={`yaru-btn ${settings.hapticsEnabled !== false ? 'primary' : ''}`}
          style={{ fontSize: 12 }}
          onClick={() => updateSettings({ hapticsEnabled: settings.hapticsEnabled === false })}
        >
          Feedback Tátil (Vibração): {settings.hapticsEnabled !== false ? 'Ativo' : 'Desativado'}
        </button>
      </div>

      {/* Backup Completo */}
      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <strong style={{ fontSize: 14 }}>Backup Completo do Sistema</strong>
        <div style={{ fontSize: 12, color: 'var(--yaru-text-dim)' }}>
          Salva todo o /home/ubuntu, apps instalados, favoritos, tarefas e cofre criptografado em 1 arquivo para restaurar em qualquer dispositivo.
        </div>
        <input
          ref={backupFileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              try {
                const res = restoreFullSystemBackup(String(reader.result));
                setVfs(res.vfs);
                setNotice(`Backup restaurado (${res.restoredKeys} módulos)! Recarregue ou reinicie para aplicar todas as abas.`);
                showToast('Backup completo restaurado!');
              } catch (err) {
                setNotice(err instanceof Error ? err.message : String(err));
              }
            };
            reader.readAsText(file);
          }}
        />
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="yaru-btn primary"
            style={{ flex: 1, fontSize: 12 }}
            onClick={() => {
              const json = exportFullSystemBackup(vfs);
              void exportFileToIphone('ubuntu-26.04-full-backup.json', json);
              setNotice('Backup completo exportado!');
            }}
          >
            <Download size={14} /> Exportar Tudo
          </button>
          <button
            type="button"
            className="yaru-btn"
            style={{ flex: 1, fontSize: 12 }}
            onClick={() => backupFileRef.current?.click()}
          >
            <Upload size={14} /> Restaurar Tudo
          </button>
        </div>

        <div
          style={{
            marginTop: 6,
            padding: 9,
            borderRadius: 10,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid var(--yaru-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <strong style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Cloud size={14} color="#38BDF8" /> Sync em Nuvem Criptografado (GitHub Gist)
          </strong>
          <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>
            Salva todo o sistema criptografado (AES-256) em um Gist privado para restaurar após reinstalar o `.ipa`.
          </div>
          <input
            type="password"
            className="yaru-input mono"
            style={{ fontSize: 16 }}
            placeholder="GitHub Token (escopo gist)"
            value={cloudCfg.token}
            onChange={(e) => setCloudCfg((c) => ({ ...c, token: e.target.value }))}
          />
          <input
            type="password"
            className="yaru-input"
            style={{ fontSize: 16 }}
            placeholder="Senha para criptografar/descriptografar"
            value={cloudPass}
            onChange={(e) => setCloudPass(e.target.value)}
          />
          <input
            className="yaru-input mono"
            style={{ fontSize: 16 }}
            placeholder="ID do Gist (preenchido após 1º envio)"
            value={cloudCfg.gistId}
            onChange={(e) => setCloudCfg((c) => ({ ...c, gistId: e.target.value }))}
            autoCapitalize="off"
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="yaru-btn primary"
              style={{ flex: 1, fontSize: 11.5 }}
              disabled={cloudBusy}
              onClick={async () => {
                setCloudBusy(true);
                try {
                  const res = await uploadEncryptedBackupToGist({
                    token: cloudCfg.token,
                    passphrase: cloudPass,
                    gistId: cloudCfg.gistId,
                    vfs,
                  });
                  setCloudCfg((c) => ({ ...c, gistId: res.gistId, lastSyncAt: Date.now() }));
                  setNotice(`Enviado à nuvem (${(res.bytes / 1024).toFixed(1)} KB) • Gist ${res.gistId}`);
                  showToast('Backup salvo na nuvem com AES-256!');
                } catch (err) {
                  setNotice(err instanceof Error ? err.message : String(err));
                } finally {
                  setCloudBusy(false);
                }
              }}
            >
              <Upload size={13} /> Enviar Nuvem
            </button>
            <button
              type="button"
              className="yaru-btn"
              style={{ flex: 1, fontSize: 11.5 }}
              disabled={cloudBusy}
              onClick={async () => {
                setCloudBusy(true);
                try {
                  const res = await downloadEncryptedBackupFromGist({
                    token: cloudCfg.token,
                    passphrase: cloudPass,
                    gistId: cloudCfg.gistId,
                  });
                  setVfs(res.vfs);
                  setNotice(`Sistema restaurado da nuvem (${res.restoredKeys} módulos)!`);
                  showToast('Backup restaurado da nuvem!');
                } catch (err) {
                  setNotice(err instanceof Error ? err.message : String(err));
                } finally {
                  setCloudBusy(false);
                }
              }}
            >
              <Download size={13} /> Restaurar Nuvem
            </button>
          </div>
        </div>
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
