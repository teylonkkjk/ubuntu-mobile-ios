export interface DockerContainer {
  id: string;
  name: string;
  image: string;
  ports: string;
  status: 'running' | 'exited';
  createdAt: string;
  logs: string[];
}

const DOCKER_KEY = 'ubuntu_docker_containers_v1';
let memoryDockerState: DockerContainer[] | null = null;

function createDefaultContainers(): DockerContainer[] {
  const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
  return [
    {
      id: 'c8f12a9d4e10',
      name: 'ubuntu-nginx',
      image: 'nginx:alpine',
      ports: '0.0.0.0:8080->80/tcp',
      status: 'running',
      createdAt: ts,
      logs: [`[${ts}] /docker-entrypoint.sh: nginx ready for start up`, `[${ts}] start worker processes`],
    },
    {
      id: 'b71e44c20f91',
      name: 'ubuntu-postgres',
      image: 'postgres:17',
      ports: '5432/tcp',
      status: 'exited',
      createdAt: ts,
      logs: [`[${ts}] database system is shut down`],
    },
    {
      id: 'a39c01d8b552',
      name: 'ubuntu-redis',
      image: 'redis:7-alpine',
      ports: '6379/tcp',
      status: 'exited',
      createdAt: ts,
      logs: [`[${ts}] Ready to accept connections tcp`],
    },
  ];
}

export function loadDockerContainers(): DockerContainer[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(DOCKER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DockerContainer[];
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {
    // fallback em memória
  }
  return memoryDockerState ?? createDefaultContainers();
}

export function saveDockerContainers(containers: DockerContainer[]): void {
  memoryDockerState = containers;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DOCKER_KEY, JSON.stringify(containers));
    }
  } catch {
    // ignora erro de quota
  }
}

export function runDockerCommand(args: string[]): string {
  const containers = loadDockerContainers();
  const sub = (args[0] || 'ps').toLowerCase();

  if (sub === 'ps') {
    const showAll = args.includes('-a') || args.includes('--all');
    const list = showAll ? containers : containers.filter((c) => c.status === 'running');
    const lines = ['CONTAINER ID   IMAGE              STATUS    PORTS                      NAMES'];
    for (const c of list) {
      const st = c.status === 'running' ? 'Up 4m   ' : 'Exited  ';
      lines.push(
        `${c.id.slice(0, 12)}   ${c.image.padEnd(18, ' ')} ${st}  ${c.ports.padEnd(26, ' ')} ${c.name}`,
      );
    }
    return lines.join('\n');
  }

  if (sub === 'images') {
    const imgs = Array.from(new Set(containers.map((c) => c.image).concat(['ubuntu:26.04', 'node:22', 'python:3.14-slim'])));
    return [
      'REPOSITORY          TAG       IMAGE ID       SIZE',
      ...imgs.map((img, i) => {
        const [repo, tag = 'latest'] = img.split(':');
        return `${repo.padEnd(19, ' ')} ${tag.padEnd(9, ' ')} a1b2c3d4e50${i}   142MB`;
      }),
    ].join('\n');
  }

  if (sub === 'pull') {
    const img = args[1];
    if (!img) return 'uso: docker pull <imagem>';
    return `Using default tag\nPulling from library/${img}\nStatus: Downloaded newer image for ${img}`;
  }

  if (sub === 'run') {
    let name = '';
    let ports = '';
    let image = '';
    for (let i = 1; i < args.length; i++) {
      const a = args[i];
      if (a === '--name' && args[i + 1]) {
        name = args[++i];
      } else if (a === '-p' && args[i + 1]) {
        ports = args[++i];
      } else if (!a.startsWith('-')) {
        image = a;
      }
    }
    if (!image) return 'uso: docker run [-d] [--name nome] [-p 3000:80] <imagem>';
    const id = Math.random().toString(16).slice(2, 14).padEnd(12, '0');
    const finalName = name || `${image.split(':')[0].replace(/[^a-z0-9]/gi, '_')}_${id.slice(0, 4)}`;
    const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const created: DockerContainer = {
      id,
      name: finalName,
      image,
      ports: ports ? `0.0.0.0:${ports.replace(':', '->')}/tcp` : 'internal',
      status: 'running',
      createdAt: ts,
      logs: [`[${ts}] Container ${finalName} (${image}) started`],
    };
    saveDockerContainers([created, ...containers.filter((c) => c.name !== finalName)]);
    return `${id}\nContainer '${finalName}' (${image}) iniciado.`;
  }

  const target = args[1];
  if (!target) return `uso: docker ${sub} <container_id_ou_nome>`;
  const idx = containers.findIndex(
    (c) => c.name.toLowerCase() === target.toLowerCase() || c.id.startsWith(target.toLowerCase()),
  );
  if (idx === -1) return `Error response from daemon: No such container: ${target}`;

  const c = containers[idx];
  const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');

  if (sub === 'logs') {
    return c.logs.join('\n') || `(sem logs para ${c.name})`;
  }

  if (sub === 'start') {
    const next = [...containers];
    next[idx] = { ...c, status: 'running', logs: [...c.logs, `[${ts}] Container started`] };
    saveDockerContainers(next);
    return `${c.name} iniciado.`;
  }

  if (sub === 'stop') {
    const next = [...containers];
    next[idx] = { ...c, status: 'exited', logs: [...c.logs, `[${ts}] Container stopped (SIGTERM)`] };
    saveDockerContainers(next);
    return `${c.name} parado.`;
  }

  if (sub === 'restart') {
    const next = [...containers];
    next[idx] = { ...c, status: 'running', logs: [...c.logs, `[${ts}] Container restarted`] };
    saveDockerContainers(next);
    return `${c.name} reiniciado.`;
  }

  if (sub === 'rm') {
    saveDockerContainers(containers.filter((_, i) => i !== idx));
    return `${c.name} removido.`;
  }

  return `docker: '${sub}' não reconhecido (use ps, images, pull, run, start, stop, restart, logs, rm).`;
}
