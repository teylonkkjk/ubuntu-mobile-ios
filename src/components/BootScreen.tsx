import { useEffect, useState } from 'react';
import { ISO_DATA } from '../os/vfs';
import { useUbuntu } from '../os/useUbuntuStore';
import { UbuntuEmblem } from './UbuntuEmblem';

const BOOT_MESSAGES = [
  `[  0.000000] Linux version ${ISO_DATA.kernelVersion} (Resolute Raccoon)`,
  `[  0.142100] Reading ISO image: ${ISO_DATA.sourceIso} (${ISO_DATA.isoSizeMB} MB)`,
  `[  0.391042] squashfs: mounted minimal.squashfs (${ISO_DATA.squashfsInodes} inodes)`,
  `[  0.610884] systemd[${ISO_DATA.systemdVersion}]: Reached target Local File Systems`,
  `[  0.904120] apt-manifest: loaded ${ISO_DATA.totalPackages} real packages from ISO`,
  `[  1.240050] gnome-shell[${ISO_DATA.gnomeVersion}]: Starting Yaru ${ISO_DATA.yaruVersion} Mobile Shell`,
  `[  1.612900] Reached target Graphical Interface.`,
];

export function BootScreen() {
  const { setStage, settings, bootTarget, setBootTarget, openApp } = useUbuntu();
  const [showLogs, setShowLogs] = useState(false);
  const [lineCount, setLineCount] = useState(1);

  useEffect(() => {
    const stepTimer = window.setInterval(() => {
      setLineCount((c) => Math.min(BOOT_MESSAGES.length, c + 1));
    }, 260);
    const doneTimer = window.setTimeout(() => {
      setStage(settings.lockPin ? 'locked' : 'desktop');
      if (!settings.lockPin && (bootTarget === 'terminal' || bootTarget === 'installer')) {
        openApp(bootTarget);
        setBootTarget('desktop');
      }
    }, 2100);
    return () => {
      window.clearInterval(stepTimer);
      window.clearTimeout(doneTimer);
    };
  }, [bootTarget, openApp, setBootTarget, setStage, settings.lockPin]);

  return (
    <div className="boot-screen" onClick={() => setShowLogs((v) => !v)}>
      <div style={{ fontSize: 11, color: '#9CA3AF', letterSpacing: 1 }}>
        {ISO_DATA.sourceIso}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
        <UbuntuEmblem size={88} />
        <div className="boot-spinner" />
        {showLogs && (
          <div
            className="mono"
            style={{
              maxWidth: 340,
              fontSize: 10.5,
              lineHeight: 1.45,
              color: '#86EFAC',
              background: 'rgba(255,255,255,0.06)',
              padding: 10,
              borderRadius: 10,
            }}
          >
            {BOOT_MESSAGES.slice(0, lineCount).map((m) => (
              <div key={m}>{m}</div>
            ))}
          </div>
        )}
      </div>

      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.3 }}>
          ubuntu <span style={{ color: '#E95420' }}>26.04.1 LTS</span>
        </div>
        <div style={{ fontSize: 11.5, color: '#9CA3AF', marginTop: 4 }}>
          Resolute Raccoon Mobile • Toque para {showLogs ? 'ocultar' : 'ver'} boot log
        </div>
      </div>
    </div>
  );
}
