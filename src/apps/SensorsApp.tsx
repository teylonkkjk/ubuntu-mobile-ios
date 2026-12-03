import { Compass, Gauge, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUbuntu } from '../os/useUbuntuStore';

type OrientationWithPerm = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
  webkitCompassHeading?: number;
};

type MotionWithPerm = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

function cardinalFromDeg(deg: number): string {
  const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  const norm = ((deg % 360) + 360) % 360;
  return dirs[Math.round(norm / 45) % 8];
}

export function SensorsApp() {
  const { showToast } = useUbuntu();
  const [permState, setPermState] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [demoMode, setDemoMode] = useState(false);
  const [alpha, setAlpha] = useState(0); // compass
  const [beta, setBeta] = useState(0); // front-back pitch (-90..90)
  const [gamma, setGamma] = useState(0); // left-right roll (-90..90)
  const [accel, setAccel] = useState({ x: 0, y: 0, z: 9.8 });

  useEffect(() => {
    if (demoMode) return;

    const onOrient = (ev: DeviceOrientationEvent) => {
      const webkitHeading = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      const heading = typeof webkitHeading === 'number'
        ? webkitHeading
        : typeof ev.alpha === 'number'
          ? (360 - ev.alpha) % 360
          : 0;
      setAlpha(Math.round(heading));
      setBeta(Math.round((ev.beta ?? 0) * 10) / 10);
      setGamma(Math.round((ev.gamma ?? 0) * 10) / 10);
    };

    const onMotion = (ev: DeviceMotionEvent) => {
      const a = ev.accelerationIncludingGravity || ev.acceleration;
      if (!a) return;
      setAccel({
        x: Math.round((a.x ?? 0) * 100) / 100,
        y: Math.round((a.y ?? 0) * 100) / 100,
        z: Math.round((a.z ?? 0) * 100) / 100,
      });
    };

    window.addEventListener('deviceorientation', onOrient);
    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [demoMode]);

  const requestIosPermissions = async () => {
    try {
      const Orient = DeviceOrientationEvent as OrientationWithPerm;
      const Motion = DeviceMotionEvent as MotionWithPerm;
      let granted = true;
      if (typeof Orient?.requestPermission === 'function') {
        const res = await Orient.requestPermission();
        if (res !== 'granted') granted = false;
      }
      if (typeof Motion?.requestPermission === 'function') {
        const res = await Motion.requestPermission();
        if (res !== 'granted') granted = false;
      }
      setPermState(granted ? 'granted' : 'denied');
      setDemoMode(false);
      showToast(granted ? 'Sensores iOS autorizados!' : 'Permissão negada pelo iOS.');
    } catch {
      setDemoMode(true);
      showToast('Sensores reais indisponíveis aqui; modo demonstração ativado.');
    }
  };

  // Clamp bubble position (-42..42 SVG units inside radius 55 circle)
  const bubbleX = Math.max(-40, Math.min(40, gamma * 1.4));
  const bubbleY = Math.max(-40, Math.min(40, beta * 1.4));
  const isLevel = Math.abs(beta) <= 2 && Math.abs(gamma) <= 2;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10, overflowY: 'auto' }}>
      <div className="yaru-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
            <Compass size={15} color="var(--yaru-accent)" /> Sensores de Hardware
          </strong>
          <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>
            Estado: {demoMode ? 'Simulação Manual' : permState === 'granted' ? 'Ativo (iOS)' : 'Leitura Automática'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="yaru-btn primary" style={{ fontSize: 12 }} onClick={() => void requestIosPermissions()}>
            <ShieldCheck size={13} /> Ativar iOS
          </button>
          <button type="button" className={`yaru-btn ${demoMode ? 'primary' : ''}`} style={{ fontSize: 12 }} onClick={() => setDemoMode((v) => !v)}>
            {demoMode ? 'Modo Real' : 'Simular'}
          </button>
        </div>
      </div>

      {demoMode && (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
          <label>Inclinação X (Gamma: {gamma}°): <input type="range" min={-45} max={45} value={gamma} onChange={(e) => setGamma(Number(e.target.value))} style={{ width: '100%' }} /></label>
          <label>Inclinação Y (Beta: {beta}°): <input type="range" min={-45} max={45} value={beta} onChange={(e) => setBeta(Number(e.target.value))} style={{ width: '100%' }} /></label>
          <label>Bússola ({alpha}°): <input type="range" min={0} max={359} value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} style={{ width: '100%' }} /></label>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>Nível de Bolha (Spirit Level)</strong>
          <svg width="140" height="140" viewBox="-70 -70 140 140">
            <circle cx="0" cy="0" r="62" fill="#0B0B10" stroke={isLevel ? '#22C55E' : '#374151'} strokeWidth="3" />
            <circle cx="0" cy="0" r="20" fill="none" stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" />
            <line x1="-60" y1="0" x2="60" y2="0" stroke="rgba(255,255,255,0.12)" />
            <line x1="0" y1="-60" x2="0" y2="60" stroke="rgba(255,255,255,0.12)" />
            <circle cx={bubbleX} cy={bubbleY} r="13" fill={isLevel ? '#22C55E' : '#E95420'} opacity="0.92" />
          </svg>
          <div className="mono" style={{ fontSize: 12, color: isLevel ? '#4ADE80' : '#D1D5DB' }}>
            X: {gamma}° • Y: {beta}° {isLevel ? '(NIVELADO)' : ''}
          </div>
        </div>

        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>Bússola Digital</strong>
          <svg width="140" height="140" viewBox="-70 -70 140 140">
            <circle cx="0" cy="0" r="62" fill="#0B0B10" stroke="#374151" strokeWidth="3" />
            <text x="0" y="-46" textAnchor="middle" fill="#EF4444" fontSize="11" fontWeight="700">N</text>
            <text x="48" y="4" textAnchor="middle" fill="#9CA3AF" fontSize="10">L</text>
            <text x="0" y="54" textAnchor="middle" fill="#9CA3AF" fontSize="10">S</text>
            <text x="-48" y="4" textAnchor="middle" fill="#9CA3AF" fontSize="10">O</text>
            <g transform={`rotate(${alpha})`}>
              <polygon points="0,-40 7,0 -7,0" fill="#E95420" />
              <polygon points="0,40 7,0 -7,0" fill="#6B7280" />
            </g>
            <circle cx="0" cy="0" r="5" fill="#fff" />
          </svg>
          <div className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
            {alpha}° {cardinalFromDeg(alpha)}
          </div>
        </div>
      </div>

      <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <Gauge size={14} color="var(--yaru-accent)" /> Acelerômetro (m/s²)
        </strong>
        {(['x', 'y', 'z'] as const).map((axis) => {
          const val = accel[axis];
          const pct = Math.min(100, (Math.abs(val) / 20) * 100);
          return (
            <div key={axis} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="mono" style={{ width: 22, fontSize: 12, textTransform: 'uppercase' }}>{axis}:</span>
              <div style={{ flex: 1, height: 8, borderRadius: 99, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: 'var(--yaru-accent)' }} />
              </div>
              <span className="mono" style={{ width: 64, textAlign: 'right', fontSize: 12 }}>{val.toFixed(2)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
