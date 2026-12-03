export interface AdaptiveStreamProfile {
  fps: number;
  quality: number;
  label: string;
}

export function computeAdaptiveStreamProfile(
  latencyMs: number,
  currentFps: number,
  currentQuality: number,
): AdaptiveStreamProfile {
  void currentFps;
  void currentQuality;
  if (latencyMs < 180) {
    return { fps: 5, quality: 80, label: 'Excelente' };
  }
  if (latencyMs <= 450) {
    return { fps: 3, quality: 62, label: 'Estável' };
  }
  if (latencyMs <= 900) {
    return { fps: 2, quality: 45, label: '4G/Moderado' };
  }
  return { fps: 1, quality: 32, label: 'Econômico' };
}
