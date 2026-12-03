import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Activity, Gauge, Globe, Network, Search, Shield } from 'lucide-react';
import { useState } from 'react';

type Tab = 'ping' | 'dns' | 'speed' | 'ports';

async function httpProbe(url: string): Promise<{ status: number; ms: number; text: string }> {
  const t0 = performance.now();
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.get({ url, connectTimeout: 4000, readTimeout: 10000 });
    return {
      status: res.status,
      ms: Math.max(1, Math.round(performance.now() - t0)),
      text: typeof res.data === 'string' ? res.data : JSON.stringify(res.data),
    };
  }
  const resp = await fetch(url);
  const text = await resp.text();
  return {
    status: resp.status,
    ms: Math.max(1, Math.round(performance.now() - t0)),
    text,
  };
}

export function NetToolsApp() {
  const [tab, setTab] = useState<Tab>('ping');
  const [publicIp, setPublicIp] = useState<string | null>(null);
  const [pingUrl, setPingUrl] = useState('https://ubuntu.com');
  const [pingResult, setPingResult] = useState<string | null>(null);

  const [dnsDomain, setDnsDomain] = useState('github.com');
  const [dnsType, setDnsType] = useState('A');
  const [dnsRows, setDnsRows] = useState<{ name: string; data: string; TTL: number }[]>([]);
  const [dnsError, setDnsError] = useState<string | null>(null);

  const [speedResult, setSpeedResult] = useState<string | null>(null);
  const [testingSpeed, setTestingSpeed] = useState(false);

  const [lanHost, setLanHost] = useState('192.168.0.106');
  const [portResults, setPortResults] = useState<{ port: number; state: string; ms: number }[]>([]);
  const [scanningPorts, setScanningPorts] = useState(false);

  const checkIpAndPing = async () => {
    setPingResult('Testando conectividade...');
    try {
      const ipProbe = await httpProbe('https://api.ipify.org?format=json');
      const ipObj = JSON.parse(ipProbe.text) as { ip?: string };
      if (ipObj.ip) setPublicIp(ipObj.ip);
    } catch {}
    try {
      const target = /^https?:\/\//i.test(pingUrl) ? pingUrl : `https://${pingUrl}`;
      const res = await httpProbe(target);
      setPingResult(`HTTP ${res.status} • Latência ${res.ms} ms (${res.text.length} bytes recebidos)`);
    } catch (err) {
      setPingResult(`Falha: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const lookupDns = async (e: React.FormEvent) => {
    e.preventDefault();
    setDnsError(null);
    setDnsRows([]);
    try {
      const url = `https://dns.google/resolve?name=${encodeURIComponent(dnsDomain.trim())}&type=${encodeURIComponent(dnsType)}`;
      const res = await httpProbe(url);
      const parsed = JSON.parse(res.text) as { Answer?: { name: string; data: string; TTL: number }[] };
      setDnsRows(parsed.Answer || []);
      if (!parsed.Answer || parsed.Answer.length === 0) setDnsError('Nenhum registro encontrado.');
    } catch (err) {
      setDnsError(err instanceof Error ? err.message : String(err));
    }
  };

  const runSpeedTest = async () => {
    setTestingSpeed(true);
    setSpeedResult('Baixando amostra de teste...');
    try {
      const t0 = performance.now();
      const res = await httpProbe('https://raw.githubusercontent.com/torvalds/linux/master/MAINTAINERS');
      const sec = Math.max(0.05, (performance.now() - t0) / 1000);
      const bytes = res.text.length;
      const mbps = ((bytes * 8) / sec / 1_000_000).toFixed(2);
      setSpeedResult(`Velocidade estimada: ${mbps} Mbps (${Math.round(bytes / 1024)} KB em ${sec.toFixed(2)}s)`);
    } catch (err) {
      setSpeedResult(`Erro no teste: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTestingSpeed(false);
    }
  };

  const scanLanPorts = async () => {
    setScanningPorts(true);
    const ports = [8765, 80, 443, 3000, 5000, 8000, 8080, 11434];
    const results: { port: number; state: string; ms: number }[] = [];
    for (const port of ports) {
      const t0 = performance.now();
      try {
        const res = await httpProbe(`http://${lanHost.trim()}:${port}/`);
        results.push({ port, state: `Aberta (HTTP ${res.status})`, ms: Math.round(performance.now() - t0) });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        results.push({
          port,
          state: msg.toLowerCase().includes('timeout') ? 'Timeout / Filtrada' : 'Fechada / Sem HTTP',
          ms: Math.round(performance.now() - t0),
        });
      }
    }
    setPortResults(results);
    setScanningPorts(false);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'ping' as const, label: 'IP & Ping', icon: Activity },
          { id: 'dns' as const, label: 'DNS (DoH)', icon: Globe },
          { id: 'speed' as const, label: 'Velocidade', icon: Gauge },
          { id: 'ports' as const, label: 'Portas LAN', icon: Shield },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`yaru-btn ${tab === t.id ? 'primary' : ''}`}
            style={{ padding: '6px 10px', fontSize: 12, flexShrink: 0 }}
            onClick={() => setTab(t.id)}
          >
            <t.icon size={13} /> {t.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tab === 'ping' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
              <Network size={15} color="var(--yaru-accent)" /> Teste de Latência & IP Público
            </strong>
            <input className="yaru-input mono" style={{ fontSize: 16 }} value={pingUrl} onChange={(e) => setPingUrl(e.target.value)} autoCapitalize="off" />
            <button type="button" className="yaru-btn primary" onClick={() => void checkIpAndPing()}>
              Descobrir IP & Testar Latência
            </button>
            {publicIp && <div className="mono" style={{ fontSize: 12.5, color: '#86EFAC' }}>IP Público: {publicIp}</div>}
            {pingResult && <div className="mono" style={{ fontSize: 12.5 }}>{pingResult}</div>}
          </div>
        )}

        {tab === 'dns' && (
          <>
            <form onSubmit={(e) => void lookupDns(e)} className="yaru-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input className="yaru-input mono" style={{ flex: 1, minWidth: 140, fontSize: 16 }} value={dnsDomain} onChange={(e) => setDnsDomain(e.target.value)} autoCapitalize="off" />
              <select className="yaru-input" style={{ width: 90, fontSize: 16 }} value={dnsType} onChange={(e) => setDnsType(e.target.value)}>
                <option value="A">A</option>
                <option value="AAAA">AAAA</option>
                <option value="MX">MX</option>
                <option value="TXT">TXT</option>
                <option value="CNAME">CNAME</option>
              </select>
              <button type="submit" className="yaru-btn primary"><Search size={14} /></button>
            </form>
            {dnsError && <div className="yaru-card" style={{ color: '#FCA5A5', fontSize: 12 }}>{dnsError}</div>}
            {dnsRows.map((r, i) => (
              <div key={`${r.data}_${i}`} className="yaru-card mono" style={{ fontSize: 12 }}>
                <strong>{r.name}</strong> (TTL {r.TTL}s) → <span style={{ color: '#93C5FD' }}>{r.data}</span>
              </div>
            ))}
          </>
        )}

        {tab === 'speed' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 13.5 }}>Medidor de Download Real</strong>
            <button type="button" className="yaru-btn primary" disabled={testingSpeed} onClick={() => void runSpeedTest()}>
              <Gauge size={14} /> {testingSpeed ? 'Medindo...' : 'Iniciar Teste de Velocidade'}
            </button>
            {speedResult && <div className="mono" style={{ fontSize: 13, color: '#86EFAC' }}>{speedResult}</div>}
          </div>
        )}

        {tab === 'ports' && (
          <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <strong style={{ fontSize: 13.5 }}>Scanner de Portas HTTP na Rede Local</strong>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="yaru-input mono" style={{ flex: 1, fontSize: 16 }} value={lanHost} onChange={(e) => setLanHost(e.target.value)} placeholder="IP do notebook (ex: 192.168.0.106)" />
              <button type="button" className="yaru-btn primary" disabled={scanningPorts} onClick={() => void scanLanPorts()}>
                {scanningPorts ? 'Testando...' : 'Escanear'}
              </button>
            </div>
            {portResults.map((p) => (
              <div key={p.port} className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '5px 8px', borderRadius: 8, background: 'var(--yaru-surface-elevated)' }}>
                <span>Porta {p.port}</span>
                <span style={{ color: p.state.startsWith('Aberta') ? '#4ADE80' : '#9CA3AF' }}>{p.state} ({p.ms}ms)</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
