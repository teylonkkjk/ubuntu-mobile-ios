import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { CloudRain, CloudSun, Droplets, MapPin, RefreshCw, Search, Sun, Wind } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

interface WeatherData {
  city: string;
  country: string;
  temp: number;
  feelsLike: number;
  humidity: number;
  windKmh: number;
  code: number;
  days: { date: string; max: number; min: number; code: number; rainProb: number }[];
}

const SAVED_CITY_KEY = 'ubuntu_weather_city_v1';

function wmoDescription(code: number): { label: string; kind: 'sun' | 'cloud' | 'rain' } {
  if (code === 0) return { label: 'Céu limpo', kind: 'sun' };
  if (code <= 3) return { label: 'Parcialmente nublado', kind: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Neblina / Nevoeiro', kind: 'cloud' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Chuva', kind: 'rain' };
  if (code >= 95) return { label: 'Tempestade com trovoadas', kind: 'rain' };
  return { label: 'Nublado', kind: 'cloud' };
}

async function fetchJson<T>(url: string): Promise<T> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url, connectTimeout: 8000, readTimeout: 8000 });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as T;
  }
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return (await resp.json()) as T;
}

export function WeatherApp() {
  const [cityInput, setCityInput] = useState(() => {
    try {
      return localStorage.getItem(SAVED_CITY_KEY) || 'São Paulo';
    } catch {
      return 'São Paulo';
    }
  });
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWeather = useCallback(async (cityName: string) => {
    const clean = cityName.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=1&language=pt&format=json`;
      const geo = await fetchJson<{
        results?: { name: string; country?: string; latitude: number; longitude: number }[];
      }>(geoUrl);
      const hit = geo.results?.[0];
      if (!hit) {
        setError(`Cidade não encontrada: "${clean}"`);
        setLoading(false);
        return;
      }

      const fcUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${hit.latitude}&longitude=${hit.longitude}` +
        `&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5`;

      const fc = await fetchJson<{
        current: {
          temperature_2m: number;
          relative_humidity_2m: number;
          apparent_temperature: number;
          wind_speed_10m: number;
          weather_code: number;
        };
        daily: {
          time: string[];
          weather_code: number[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
          precipitation_probability_max?: number[];
        };
      }>(fcUrl);

      try {
        localStorage.setItem(SAVED_CITY_KEY, hit.name);
      } catch {}

      setWeather({
        city: hit.name,
        country: hit.country || '',
        temp: Math.round(fc.current.temperature_2m),
        feelsLike: Math.round(fc.current.apparent_temperature),
        humidity: Math.round(fc.current.relative_humidity_2m),
        windKmh: Math.round(fc.current.wind_speed_10m),
        code: fc.current.weather_code,
        days: fc.daily.time.map((date, idx) => ({
          date,
          max: Math.round(fc.daily.temperature_2m_max[idx]),
          min: Math.round(fc.daily.temperature_2m_min[idx]),
          code: fc.daily.weather_code[idx],
          rainProb: fc.daily.precipitation_probability_max?.[idx] ?? 0,
        })),
      });
    } catch (err) {
      setError(`Falha ao consultar clima ao vivo: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWeather(cityInput);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const desc = weather ? wmoDescription(weather.code) : null;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void loadWeather(cityInput);
        }}
        style={{ display: 'flex', gap: 6 }}
      >
        <div style={{ position: 'relative', flex: 1 }}>
          <Search
            size={15}
            color="var(--yaru-text-dim)"
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            className="yaru-input"
            style={{ paddingLeft: 32, fontSize: 16 }}
            placeholder="Buscar cidade (ex: Curitiba, Lisboa)..."
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
          />
        </div>
        <button type="submit" className="yaru-btn primary" disabled={loading}>
          <RefreshCw size={14} />
        </button>
      </form>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {loading && (
          <div className="yaru-card" style={{ textAlign: 'center', fontSize: 13 }}>
            Consultando previsão ao vivo (Open-Meteo)...
          </div>
        )}

        {error && (
          <div className="yaru-card" style={{ borderColor: '#EF4444', color: '#FCA5A5', fontSize: 12.5 }}>
            {error}
          </div>
        )}

        {weather && desc && (
          <>
            <div
              className="yaru-card"
              style={{
                background: 'linear-gradient(135deg, rgba(14,165,233,0.22), rgba(30,41,59,0.92))',
                border: '1px solid rgba(56,189,248,0.35)',
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 15, fontWeight: 700 }}>
                    <MapPin size={15} color="#38BDF8" />
                    {weather.city}{weather.country ? `, ${weather.country}` : ''}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#BAE6FD', marginTop: 2 }}>{desc.label}</div>
                </div>
                {desc.kind === 'sun' ? (
                  <Sun size={36} color="#FACC15" />
                ) : desc.kind === 'rain' ? (
                  <CloudRain size={36} color="#60A5FA" />
                ) : (
                  <CloudSun size={36} color="#E2E8F0" />
                )}
              </div>

              <div className="tabular" style={{ fontSize: 44, fontWeight: 800, lineHeight: 1 }}>
                {weather.temp}°C
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 12 }}>
                <div style={{ background: 'rgba(0,0,0,0.22)', padding: 8, borderRadius: 10 }}>
                  <div style={{ color: '#94A3B8' }}>Sensação</div>
                  <strong>{weather.feelsLike}°C</strong>
                </div>
                <div style={{ background: 'rgba(0,0,0,0.22)', padding: 8, borderRadius: 10 }}>
                  <div style={{ color: '#94A3B8', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Droplets size={12} /> Umidade
                  </div>
                  <strong>{weather.humidity}%</strong>
                </div>
                <div style={{ background: 'rgba(0,0,0,0.22)', padding: 8, borderRadius: 10 }}>
                  <div style={{ color: '#94A3B8', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Wind size={12} /> Vento
                  </div>
                  <strong>{weather.windKmh} km/h</strong>
                </div>
              </div>
            </div>

            <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13.5 }}>Previsão para 5 dias</strong>
              {weather.days.map((d) => {
                const dayLabel = new Date(`${d.date}T12:00:00`).toLocaleDateString('pt-BR', {
                  weekday: 'short',
                  day: '2-digit',
                  month: '2-digit',
                });
                const info = wmoDescription(d.code);
                return (
                  <div
                    key={d.date}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 8px',
                      borderRadius: 8,
                      background: 'var(--yaru-surface-elevated)',
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ textTransform: 'capitalize', width: 95 }}>{dayLabel}</span>
                    <span style={{ color: '#93C5FD', fontSize: 11.5 }}>{info.label} ({d.rainProb}%)</span>
                    <span className="tabular mono">
                      <strong>{d.max}°</strong> / {d.min}°
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
