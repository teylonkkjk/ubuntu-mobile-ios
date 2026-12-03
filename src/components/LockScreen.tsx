import { Fingerprint, Lock, Unlock, UserCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { authenticateBiometric } from '../os/nativeSystem';
import { ISO_DATA, listDir } from '../os/vfs';
import { useUbuntu } from '../os/useUbuntuStore';

export function LockScreen() {
  const {
    vfs,
    settings,
    updateSettings,
    setCwd,
    setStage,
    bootTarget,
    setBootTarget,
    openApp,
    triggerHaptic,
    showToast,
    enterGuestMode,
  } = useUbuntu();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [bioChecking, setBioChecking] = useState(false);

  const linuxUsers = useMemo(() => {
    const dirs = listDir(vfs, '/home')
      .filter((n) => n.type === 'dir')
      .map((n) => n.name);
    if (!dirs.includes(settings.userName)) return [settings.userName, ...dirs];
    return dirs;
  }, [vfs, settings.userName]);

  const wallpaper =
    ISO_DATA.wallpapers.find((w) => w.id === settings.wallpaperId) ||
    ISO_DATA.wallpapers[0];

  const now = new Date();
  const timeStr = now.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateStr = now.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const completeUnlock = () => {
    setError(false);
    triggerHaptic('success');
    const homeDir = linuxUsers.includes(settings.userName)
      ? `/home/${settings.userName}`
      : '/home/ubuntu';
    setCwd(homeDir);
    setStage('desktop');
    if (bootTarget === 'terminal' || bootTarget === 'installer') {
      openApp(bootTarget);
      setBootTarget('desktop');
    }
  };

  const handleUnlock = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!settings.lockPin || pin === settings.lockPin) {
      completeUnlock();
    } else {
      triggerHaptic('error');
      setError(true);
      setPin('');
    }
  };

  const handleBiometric = async () => {
    if (bioChecking) return;
    setBioChecking(true);
    try {
      const res = await authenticateBiometric();
      if (res.success) {
        completeUnlock();
      } else if (res.error) {
        showToast(res.error);
      }
    } finally {
      setBioChecking(false);
    }
  };

  return (
    <div
      className="lock-screen"
      style={{ backgroundImage: `url("${settings.customWallpaperSrc || wallpaper.src}")` }}
    >
      <div className="lock-backdrop" />

      <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', marginTop: 18 }}>
        <div className="tabular" style={{ fontSize: 64, fontWeight: 700, letterSpacing: -2 }}>
          {timeStr}
        </div>
        <div style={{ fontSize: 16, textTransform: 'capitalize', opacity: 0.9 }}>
          {dateStr}
        </div>
      </div>

      <form
        onSubmit={handleUnlock}
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 300,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #E95420, #77216F)',
            display: 'grid',
            placeItems: 'center',
            fontSize: 26,
            fontWeight: 800,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          }}
        >
          {settings.userName.slice(0, 1).toUpperCase()}
        </div>
        <div style={{ fontSize: 17, fontWeight: 700 }}>
          {settings.userName}@{settings.hostname}
        </div>

        {linuxUsers.length > 1 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            {linuxUsers.map((usr) => {
              const active = usr === settings.userName;
              return (
                <button
                  key={usr}
                  type="button"
                  onClick={() => updateSettings({ userName: usr })}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 999,
                    border: active ? '1px solid var(--yaru-accent)' : '1px solid rgba(255,255,255,0.2)',
                    background: active ? 'rgba(233,84,32,0.28)' : 'rgba(0,0,0,0.4)',
                    color: '#fff',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {usr}
                </button>
              );
            })}
          </div>
        )}

        {settings.lockPin && (
          <input
            type="password"
            inputMode="numeric"
            placeholder={error ? 'Senha incorreta' : 'Digite a senha/PIN'}
            value={pin}
            onChange={(e) => {
              setError(false);
              setPin(e.target.value);
            }}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 12,
              border: `1px solid ${error ? '#EF4444' : 'rgba(255,255,255,0.28)'}`,
              background: 'rgba(0,0,0,0.45)',
              color: '#fff',
              textAlign: 'center',
              outline: 'none',
              fontSize: 16,
            }}
            autoFocus
          />
        )}

        <button
          type="submit"
          style={{
            width: '100%',
            padding: '11px 16px',
            borderRadius: 14,
            border: 'none',
            background: 'var(--yaru-accent)',
            color: '#fff',
            fontWeight: 700,
            fontSize: 15,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          {settings.lockPin ? <Lock size={16} /> : <Unlock size={16} />}
          Entrar no Ubuntu 26.04
        </button>

        <button
          type="button"
          disabled={bioChecking}
          onClick={() => void handleBiometric()}
          style={{
            width: '100%',
            padding: '9px 14px',
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.24)',
            background: 'rgba(0,0,0,0.42)',
            color: '#fff',
            fontWeight: 600,
            fontSize: 13.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
          }}
        >
          <Fingerprint size={16} color="#4ADE80" />
          {bioChecking ? 'Verificando...' : 'Desbloquear com Biometria'}
        </button>

        <button
          type="button"
          onClick={() => {
            void triggerHaptic('medium');
            enterGuestMode();
          }}
          style={{
            width: '100%',
            padding: '8px 14px',
            borderRadius: 12,
            border: '1px solid rgba(255,255,255,0.18)',
            background: 'rgba(255,255,255,0.08)',
            color: '#E5E7EB',
            fontWeight: 600,
            fontSize: 12.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
          }}
        >
          <UserCheck size={15} color="#FBBF24" />
          Modo Convidado Temporário
        </button>
      </form>

      <div style={{ position: 'relative', zIndex: 2, fontSize: 12, opacity: 0.8 }}>
        GNOME Display Manager • {ISO_DATA.distroName}
      </div>
    </div>
  );
}
