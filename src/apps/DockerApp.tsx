import { Box, Play, Plus, RotateCcw, Square, Terminal, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { loadDockerContainers, runDockerCommand, type DockerContainer } from '../os/dockerEngine';
import { useUbuntu } from '../os/useUbuntuStore';

export function DockerApp() {
  const { showToast } = useUbuntu();
  const [containers, setContainers] = useState<DockerContainer[]>(loadDockerContainers);
  const [image, setImage] = useState('node:22-alpine');
  const [name, setName] = useState('');
  const [ports, setPorts] = useState('3000:3000');
  const [logsTarget, setLogsTarget] = useState<string | null>(null);
  const [logsOutput, setLogsOutput] = useState('');

  const refresh = () => setContainers(loadDockerContainers());

  const execDocker = (args: string[]) => {
    const out = runDockerCommand(args);
    refresh();
    showToast(out.split('\n').pop() || 'Comando Docker executado');
  };

  const handleRun = (e: React.FormEvent) => {
    e.preventDefault();
    if (!image.trim()) return;
    const args = ['run', '-d'];
    if (name.trim()) args.push('--name', name.trim());
    if (ports.trim()) args.push('-p', ports.trim());
    args.push(image.trim());
    execDocker(args);
    setName('');
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 10 }}>
      <form onSubmit={handleRun} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5 }}>
          <Box size={15} color="#38BDF8" /> Novo Container Docker
        </strong>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
          <input
            className="yaru-input mono"
            style={{ fontSize: 16 }}
            placeholder="Imagem (ex: nginx:alpine)"
            value={image}
            onChange={(e) => setImage(e.target.value)}
            autoCapitalize="off"
          />
          <input
            className="yaru-input mono"
            style={{ fontSize: 16 }}
            placeholder="Nome (opcional)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoCapitalize="off"
          />
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            className="yaru-input mono"
            style={{ flex: 1, fontSize: 16 }}
            placeholder="Portas (ex: 8080:80)"
            value={ports}
            onChange={(e) => setPorts(e.target.value)}
          />
          <button type="submit" className="yaru-btn primary">
            <Plus size={14} /> docker run
          </button>
        </div>
      </form>

      {logsTarget && (
        <div className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong className="mono" style={{ fontSize: 12 }}>Logs: {logsTarget}</strong>
            <button type="button" className="yaru-btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => setLogsTarget(null)}>
              Fechar
            </button>
          </div>
          <pre className="mono" style={{ margin: 0, padding: 8, background: '#09090D', borderRadius: 8, fontSize: 11, color: '#86EFAC', maxHeight: 130, overflowY: 'auto' }}>
            {logsOutput}
          </pre>
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {containers.map((c) => {
          const running = c.status === 'running';
          return (
            <div key={c.id} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: running ? '#22C55E' : '#6B7280' }} />
                    <strong className="mono" style={{ fontSize: 13.5 }}>{c.name}</strong>
                  </div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--yaru-text-dim)', marginTop: 2 }}>
                    {c.image} • {c.ports}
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
                  }}
                >
                  {running ? 'running' : 'exited'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {running ? (
                  <button type="button" className="yaru-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => execDocker(['stop', c.name])}>
                    <Square size={12} /> Parar
                  </button>
                ) : (
                  <button type="button" className="yaru-btn primary" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => execDocker(['start', c.name])}>
                    <Play size={12} /> Iniciar
                  </button>
                )}
                <button type="button" className="yaru-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => execDocker(['restart', c.name])}>
                  <RotateCcw size={12} /> Reiniciar
                </button>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => {
                    setLogsTarget(c.name);
                    setLogsOutput(runDockerCommand(['logs', c.name]));
                  }}
                >
                  <Terminal size={12} /> Logs
                </button>
                <button type="button" className="yaru-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => execDocker(['rm', c.name])}>
                  <Trash2 size={12} color="#EF4444" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
