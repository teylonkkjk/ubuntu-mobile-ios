import {
  Clock,
  FileText,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Shield,
  Square,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import {
  loadSystemServices,
  runCrontab,
  runJournalctl,
  runSystemctl,
  runUfw,
  saveSystemServices,
  type SystemServicesState,
} from '../os/systemServices';
import { useUbuntu } from '../os/useUbuntuStore';

type Tab = 'services' | 'ufw' | 'journal' | 'cron';

export function SystemdApp() {
  const { showToast } = useUbuntu();
  const [tab, setTab] = useState<Tab>('services');
  const [sys, setSys] = useState<SystemServicesState>(loadSystemServices);
  const [query, setQuery] = useState('');
  const [logLevel, setLogLevel] = useState<'all' | 'info' | 'warn' | 'err'>('all');
  const [newPort, setNewPort] = useState('80/tcp');
  const [newAction, setNewAction] = useState<'allow' | 'deny'>('allow');
  const [cronSched, setCronSched] = useState('*/15 * * * *');
  const [cronCmd, setCronCmd] = useState('echo "backup ok"');

  const refresh = () => setSys(loadSystemServices());

  const execSystemctl = (sub: string, unit: string) => {
    const msg = runSystemctl([sub, unit]);
    refresh();
    showToast(msg);
  };

  const toggleUfw = () => {
    const msg = runUfw([sys.ufwEnabled ? 'disable' : 'enable']);
    refresh();
    showToast(msg);
  };

  const addUfwRule = (e: React.FormEvent) => {
    e.preventDefault();
    const port = newPort.trim();
    if (!port) return;
    const msg = runUfw([newAction, port]);
    setNewPort('');
    refresh();
    showToast(msg);
  };

  const removeUfwRule = (idx: number) => {
    const msg = runUfw(['delete', String(idx + 1)]);
    refresh();
    showToast(msg);
  };

  const addCronJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cronSched.trim() || !cronCmd.trim()) return;
    const msg = runCrontab(['add', cronSched.trim(), cronCmd.trim()]);
    refresh();
    showToast(msg);
  };

  const removeCronJob = (id: string) => {
    const cur = loadSystemServices();
    saveSystemServices({ ...cur, cronJobs: cur.cronJobs.filter((c) => c.id !== id) });
    refresh();
    showToast('Tarefa Cron removida.');
  };

  const activeCount = sys.services.filter((s) => s.status === 'active').length;
  const filteredServices = sys.services.filter((s) => {
    const q = query.trim().toLowerCase();
    return !q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
  });
  const filteredLogs = [...sys.journal]
    .reverse()
    .filter((j) => logLevel === 'all' || j.level === logLevel);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      {/* Abas superiores */}
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'services' as const, label: `Serviços (${activeCount}/${sys.services.length})`, icon: Server },
          { id: 'ufw' as const, label: `Firewall (${sys.ufwEnabled ? 'ON' : 'OFF'})`, icon: Shield },
          { id: 'journal' as const, label: `Logs (${sys.journal.length})`, icon: FileText },
          { id: 'cron' as const, label: `Cron (${sys.cronJobs.length})`, icon: Clock },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            className={`yaru-btn ${tab === item.id ? 'primary' : ''}`}
            style={{ padding: '6px 10px', fontSize: 12, flexShrink: 0 }}
            onClick={() => {
              refresh();
              setTab(item.id);
            }}
          >
            <item.icon size={13} />
            {item.label}
          </button>
        ))}
      </div>

      {/* Conteúdo */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {tab === 'services' && (
          <>
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                color="var(--yaru-text-dim)"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                className="yaru-input"
                style={{ paddingLeft: 32, fontSize: 16 }}
                placeholder="Filtrar unidades systemd..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            {filteredServices.map((svc) => {
              const running = svc.status === 'active';
              return (
                <div key={svc.name} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: running ? '#22C55E' : '#6B7280',
                            flexShrink: 0,
                          }}
                        />
                        <strong className="mono" style={{ fontSize: 13 }}>{svc.name}</strong>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', marginTop: 2 }}>
                        {svc.description}
                      </div>
                    </div>
                    <span
                      className="mono"
                      style={{
                        fontSize: 11,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: running ? 'rgba(34,197,94,0.16)' : 'rgba(107,114,128,0.2)',
                        color: running ? '#4ADE80' : '#9CA3AF',
                        flexShrink: 0,
                      }}
                    >
                      {running ? `PID ${svc.pid} • ${svc.memoryMB}M` : 'inactive'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {!running ? (
                      <button
                        type="button"
                        className="yaru-btn primary"
                        style={{ padding: '5px 10px', fontSize: 11.5 }}
                        onClick={() => execSystemctl('start', svc.name)}
                      >
                        <Play size={12} /> Iniciar
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="yaru-btn"
                        style={{ padding: '5px 10px', fontSize: 11.5 }}
                        onClick={() => execSystemctl('stop', svc.name)}
                      >
                        <Square size={12} /> Parar
                      </button>
                    )}
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{ padding: '5px 10px', fontSize: 11.5 }}
                      onClick={() => execSystemctl('restart', svc.name)}
                    >
                      <RotateCcw size={12} /> Reiniciar
                    </button>
                    <button
                      type="button"
                      className="yaru-btn"
                      style={{
                        padding: '5px 10px',
                        fontSize: 11.5,
                        color: svc.enabled ? '#4ADE80' : 'var(--yaru-text-dim)',
                      }}
                      onClick={() => execSystemctl(svc.enabled ? 'disable' : 'enable', svc.name)}
                    >
                      {svc.enabled ? 'Boot: Ativado' : 'Boot: Desativado'}
                    </button>
                  </div>
                </div>
              );
            })}
          </>
        )}

        {tab === 'ufw' && (
          <>
            <div
              className="yaru-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            >
              <div>
                <strong style={{ fontSize: 14 }}>UFW (Uncomplicated Firewall)</strong>
                <div style={{ fontSize: 12, color: sys.ufwEnabled ? '#4ADE80' : '#F87171' }}>
                  {sys.ufwEnabled ? 'Ativo e protegendo portas no boot' : 'Desativado'}
                </div>
              </div>
              <button
                type="button"
                className={`yaru-btn ${sys.ufwEnabled ? '' : 'primary'}`}
                onClick={toggleUfw}
              >
                {sys.ufwEnabled ? 'Desativar' : 'Ativar UFW'}
              </button>
            </div>

            <form onSubmit={addUfwRule} className="yaru-card" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                className="yaru-input mono"
                style={{ flex: 1, minWidth: 120, fontSize: 16 }}
                placeholder="Porta (ex: 3000/tcp)"
                value={newPort}
                onChange={(e) => setNewPort(e.target.value)}
              />
              <select
                className="yaru-input"
                style={{ width: 115, fontSize: 16 }}
                value={newAction}
                onChange={(e) => setNewAction(e.target.value as 'allow' | 'deny')}
              >
                <option value="allow">ALLOW</option>
                <option value="deny">DENY</option>
              </select>
              <button type="submit" className="yaru-btn primary">
                <Plus size={14} /> Regra
              </button>
            </form>

            {sys.ufwRules.map((rule, idx) => (
              <div
                key={rule.id}
                className="yaru-card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
              >
                <div>
                  <div className="mono" style={{ fontSize: 13.5, fontWeight: 700 }}>
                    {rule.port}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)' }}>
                    <span style={{ color: rule.action === 'ALLOW' ? '#4ADE80' : '#F87171', fontWeight: 700 }}>
                      {rule.action}
                    </span>{' '}
                    • Origem: {rule.from} {rule.comment ? `(${rule.comment})` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '6px 9px' }}
                  onClick={() => removeUfwRule(idx)}
                  title="Remover regra"
                >
                  <Trash2 size={14} color="#F87171" />
                </button>
              </div>
            ))}
          </>
        )}

        {tab === 'journal' && (
          <>
            <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 5 }}>
                {(['all', 'info', 'warn', 'err'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={`yaru-btn ${logLevel === lvl ? 'primary' : ''}`}
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    onClick={() => setLogLevel(lvl)}
                  >
                    {lvl.toUpperCase()}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="yaru-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={refresh}>
                  <RefreshCw size={12} /> Atualizar
                </button>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => {
                    runJournalctl(['--clear']);
                    refresh();
                    showToast('Journal limpo.');
                  }}
                >
                  Limpar
                </button>
              </div>
            </div>

            <div className="yaru-card mono" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
              {filteredLogs.map((entry, idx) => (
                <div
                  key={`${entry.ts}_${idx}`}
                  style={{
                    borderBottom: '1px solid rgba(255,255,255,0.06)',
                    paddingBottom: 5,
                    color: entry.level === 'warn' ? '#FBBF24' : entry.level === 'err' ? '#F87171' : '#E5E7EB',
                  }}
                >
                  <span style={{ color: '#9CA3AF' }}>{entry.ts.slice(11)} </span>
                  <strong style={{ color: '#93C5FD' }}>{entry.unit}: </strong>
                  <span>{entry.message}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'cron' && (
          <>
            <form onSubmit={addCronJob} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: 13 }}>Novo Agendamento Cron</strong>
              <input
                className="yaru-input mono"
                style={{ fontSize: 16 }}
                placeholder="Expressão (ex: */15 * * * *)"
                value={cronSched}
                onChange={(e) => setCronSched(e.target.value)}
              />
              <input
                className="yaru-input mono"
                style={{ fontSize: 16 }}
                placeholder="Comando bash (ex: sync)"
                value={cronCmd}
                onChange={(e) => setCronCmd(e.target.value)}
              />
              <button type="submit" className="yaru-btn primary">
                <Plus size={14} /> Adicionar Tarefa Cron
              </button>
            </form>

            {sys.cronJobs.map((job) => (
              <div
                key={job.id}
                className="yaru-card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="mono" style={{ fontSize: 12.5, color: '#FBBF24' }}>{job.schedule}</div>
                  <div className="mono" style={{ fontSize: 12.5, wordBreak: 'break-word' }}>{job.command}</div>
                </div>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '6px 9px' }}
                  onClick={() => removeCronJob(job.id)}
                >
                  <Trash2 size={14} color="#F87171" />
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
