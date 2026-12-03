import { ISO_DATA } from './vfs';

export interface SystemdService {
  name: string;
  description: string;
  status: 'active' | 'inactive' | 'failed';
  enabled: boolean;
  memoryMB: number;
  pid: number | null;
  since: string;
}

export interface UfwRule {
  id: string;
  port: string;
  action: 'ALLOW' | 'DENY';
  from: string;
  comment?: string;
}

export interface JournalEntry {
  ts: string;
  unit: string;
  level: 'info' | 'warn' | 'err';
  message: string;
}

export interface CronJob {
  id: string;
  schedule: string;
  command: string;
  enabled: boolean;
}

export interface SystemServicesState {
  services: SystemdService[];
  ufwEnabled: boolean;
  ufwRules: UfwRule[];
  journal: JournalEntry[];
  cronJobs: CronJob[];
}

const SYSTEMD_KEY = 'ubuntu_systemd_state_v1';
let memoryFallbackState: SystemServicesState | null = null;

function nowIsoShort(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export function createDefaultSystemState(): SystemServicesState {
  const ts = nowIsoShort();
  return {
    services: [
      {
        name: 'gnome-shell.service',
        description: `GNOME Shell ${ISO_DATA.gnomeVersion} Wayland Compositor`,
        status: 'active',
        enabled: true,
        memoryMB: 184,
        pid: 214,
        since: ts,
      },
      {
        name: 'systemd-journald.service',
        description: 'Journal Logging Service',
        status: 'active',
        enabled: true,
        memoryMB: 28,
        pid: 112,
        since: ts,
      },
      {
        name: 'NetworkManager.service',
        description: 'Network Manager (Wi-Fi / Celular iOS Bridge)',
        status: 'active',
        enabled: true,
        memoryMB: 42,
        pid: 318,
        since: ts,
      },
      {
        name: 'ssh.service',
        description: 'OpenBSD Secure Shell server',
        status: 'active',
        enabled: true,
        memoryMB: 14,
        pid: 412,
        since: ts,
      },
      {
        name: 'cron.service',
        description: 'Regular background program processing daemon',
        status: 'active',
        enabled: true,
        memoryMB: 8,
        pid: 455,
        since: ts,
      },
      {
        name: 'dockerd.service',
        description: 'Docker Application Container Engine',
        status: 'inactive',
        enabled: false,
        memoryMB: 0,
        pid: null,
        since: ts,
      },
      {
        name: 'ufw.service',
        description: 'Uncomplicated firewall',
        status: 'active',
        enabled: true,
        memoryMB: 6,
        pid: 198,
        since: ts,
      },
      {
        name: 'cups.service',
        description: 'CUPS Scheduler (AirPrint Bridge)',
        status: 'inactive',
        enabled: false,
        memoryMB: 0,
        pid: null,
        since: ts,
      },
      {
        name: 'bluetooth.service',
        description: 'Bluetooth service',
        status: 'active',
        enabled: true,
        memoryMB: 12,
        pid: 510,
        since: ts,
      },
      {
        name: 'code-server.service',
        description: 'VS Code Remote Web/IDE Host',
        status: 'inactive',
        enabled: false,
        memoryMB: 0,
        pid: null,
        since: ts,
      },
      {
        name: 'ubuntu-remote-bridge.service',
        description: 'Bridge de Controle Remoto (Notebook Agent)',
        status: 'active',
        enabled: true,
        memoryMB: 18,
        pid: 620,
        since: ts,
      },
    ],
    ufwEnabled: true,
    ufwRules: [
      { id: 'rule_ssh', port: '22/tcp', action: 'ALLOW', from: 'Anywhere', comment: 'SSH' },
      { id: 'rule_remote', port: '8765/tcp', action: 'ALLOW', from: 'Anywhere', comment: 'PC Remoto' },
    ],
    journal: [
      {
        ts,
        unit: 'kernel',
        level: 'info',
        message: `Linux version ${ISO_DATA.kernelVersion} (ubuntu-mobile@arm64) #1 SMP PREEMPT_DYNAMIC`,
      },
      {
        ts,
        unit: 'systemd',
        level: 'info',
        message: `systemd ${ISO_DATA.systemdVersion} running in system mode (+PAM +AUDIT +SELINUX +APPARMOR).`,
      },
      {
        ts,
        unit: 'NetworkManager',
        level: 'info',
        message: 'device (wlan0): state change: config -> ip-config -> activated (scope global)',
      },
      {
        ts,
        unit: 'gnome-shell',
        level: 'info',
        message: `GNOME Shell ${ISO_DATA.gnomeVersion} initialized on Yaru theme.`,
      },
      {
        ts,
        unit: 'ufw',
        level: 'info',
        message: 'Firewall active with 2 rules loaded (22/tcp, 8765/tcp).',
      },
    ],
    cronJobs: [
      {
        id: 'cron_apt',
        schedule: '0 3 * * *',
        command: 'apt update && apt autoremove -y',
        enabled: true,
      },
      {
        id: 'cron_sync',
        schedule: '*/30 * * * *',
        command: 'sync && echo "health ok"',
        enabled: true,
      },
    ],
  };
}

export function loadSystemServices(): SystemServicesState {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(SYSTEMD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SystemServicesState>;
        const def = createDefaultSystemState();
        return {
          services: Array.isArray(parsed.services) && parsed.services.length > 0 ? parsed.services : def.services,
          ufwEnabled: typeof parsed.ufwEnabled === 'boolean' ? parsed.ufwEnabled : def.ufwEnabled,
          ufwRules: Array.isArray(parsed.ufwRules) ? parsed.ufwRules : def.ufwRules,
          journal: Array.isArray(parsed.journal) && parsed.journal.length > 0 ? parsed.journal : def.journal,
          cronJobs: Array.isArray(parsed.cronJobs) ? parsed.cronJobs : def.cronJobs,
        };
      }
    }
  } catch {
    // fallback em memória
  }
  return memoryFallbackState ?? createDefaultSystemState();
}

export function saveSystemServices(state: SystemServicesState): void {
  const trimmed: SystemServicesState = {
    ...state,
    journal: state.journal.slice(-200),
  };
  memoryFallbackState = trimmed;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SYSTEMD_KEY, JSON.stringify(trimmed));
    }
  } catch {
    // ignora erro de quota ou ambiente sem localStorage real
  }
}

export function appendJournal(
  unit: string,
  message: string,
  level: 'info' | 'warn' | 'err' = 'info',
): SystemServicesState {
  const state = loadSystemServices();
  const next: SystemServicesState = {
    ...state,
    journal: [
      ...state.journal.slice(-199),
      { ts: nowIsoShort(), unit, level, message },
    ],
  };
  saveSystemServices(next);
  return next;
}

function normalizeUnitName(unit: string): string {
  const clean = unit.trim();
  return clean.endsWith('.service') ? clean : `${clean}.service`;
}

export function runSystemctl(args: string[]): string {
  const state = loadSystemServices();
  const sub = (args[0] || 'list-units').toLowerCase();
  const unitRaw = args[1];

  if (sub === 'list-units' || sub === '--all') {
    const lines = [
      'UNIT                          LOAD   ACTIVE   SUB     DESCRIPTION',
      ...state.services.map((s) => {
        const active = s.status === 'active' ? 'active  ' : 'inactive';
        const subState = s.status === 'active' ? 'running' : 'dead   ';
        return `${s.name.padEnd(29, ' ')} loaded ${active} ${subState} ${s.description}`;
      }),
      '',
      `${state.services.length} loaded units listed.`,
    ];
    return lines.join('\n');
  }

  if (sub === 'status' && !unitRaw) {
    const activeCount = state.services.filter((s) => s.status === 'active').length;
    return [
      `● ubuntu-iphone`,
      `    State: running`,
      `    Units: ${state.services.length} loaded (${activeCount} active)`,
      `   Kernel: ${ISO_DATA.kernelVersion}`,
      `  Systemd: ${ISO_DATA.systemdVersion}`,
    ].join('\n');
  }

  if (!unitRaw) {
    return 'uso: systemctl [list-units|status|start|stop|restart|enable|disable|is-active] <unidade>';
  }

  const targetName = normalizeUnitName(unitRaw);
  const idx = state.services.findIndex((s) => s.name.toLowerCase() === targetName.toLowerCase());
  if (idx === -1) {
    return `Unit ${targetName} could not be found.`;
  }

  const svc = state.services[idx];

  if (sub === 'is-active') {
    return svc.status;
  }

  if (sub === 'status') {
    return [
      `● ${svc.name} - ${svc.description}`,
      `     Loaded: loaded (/lib/systemd/system/${svc.name}; ${svc.enabled ? 'enabled' : 'disabled'})`,
      `     Active: ${svc.status === 'active' ? 'active (running)' : 'inactive (dead)'} since ${svc.since}`,
      svc.pid ? `   Main PID: ${svc.pid} (${svc.name.replace('.service', '')})` : '   Main PID: none',
      `     Memory: ${svc.memoryMB}.0M`,
    ].join('\n');
  }

  const nextServices = [...state.services];
  const nextJournal = [...state.journal];
  const ts = nowIsoShort();
  let nextUfwEnabled = state.ufwEnabled;

  if (sub === 'start') {
    const pid = svc.pid || 700 + idx * 17;
    nextServices[idx] = {
      ...svc,
      status: 'active',
      pid,
      memoryMB: svc.memoryMB || 24,
      since: ts,
    };
    if (svc.name === 'ufw.service') nextUfwEnabled = true;
    nextJournal.push({ ts, unit: 'systemd', level: 'info', message: `Started ${svc.name} (${svc.description}).` });
    saveSystemServices({ ...state, services: nextServices, ufwEnabled: nextUfwEnabled, journal: nextJournal });
    return `Serviço ${svc.name} iniciado (PID ${pid}).`;
  }

  if (sub === 'stop') {
    nextServices[idx] = {
      ...svc,
      status: 'inactive',
      pid: null,
      memoryMB: 0,
      since: ts,
    };
    if (svc.name === 'ufw.service') nextUfwEnabled = false;
    nextJournal.push({ ts, unit: 'systemd', level: 'warn', message: `Stopped ${svc.name}.` });
    saveSystemServices({ ...state, services: nextServices, ufwEnabled: nextUfwEnabled, journal: nextJournal });
    return `Serviço ${svc.name} parado.`;
  }

  if (sub === 'restart' || sub === 'reload') {
    const pid = 750 + idx * 19;
    nextServices[idx] = {
      ...svc,
      status: 'active',
      pid,
      memoryMB: svc.memoryMB || 24,
      since: ts,
    };
    nextJournal.push({ ts, unit: 'systemd', level: 'info', message: `Restarted ${svc.name} (PID ${pid}).` });
    saveSystemServices({ ...state, services: nextServices, journal: nextJournal });
    return `Serviço ${svc.name} reiniciado (PID ${pid}).`;
  }

  if (sub === 'enable') {
    nextServices[idx] = { ...svc, enabled: true };
    nextJournal.push({ ts, unit: 'systemd', level: 'info', message: `Enabled ${svc.name} on boot.` });
    saveSystemServices({ ...state, services: nextServices, journal: nextJournal });
    return `Created symlink /etc/systemd/system/multi-user.target.wants/${svc.name}.`;
  }

  if (sub === 'disable') {
    nextServices[idx] = { ...svc, enabled: false };
    nextJournal.push({ ts, unit: 'systemd', level: 'info', message: `Disabled ${svc.name} on boot.` });
    saveSystemServices({ ...state, services: nextServices, journal: nextJournal });
    return `Removed "/etc/systemd/system/multi-user.target.wants/${svc.name}".`;
  }

  return `systemctl: subcomando desconhecido '${sub}'`;
}

export function runUfw(args: string[]): string {
  const state = loadSystemServices();
  const sub = (args[0] || 'status').toLowerCase();
  const ts = nowIsoShort();

  if (sub === 'status') {
    const numbered = args.includes('numbered');
    if (!state.ufwEnabled) {
      return 'Status: inactive';
    }
    const lines = [
      'Status: active',
      '',
      numbered ? '     To                         Action      From' : 'To                         Action      From',
      numbered ? '     --                         ------      ----' : '--                         ------      ----',
      ...state.ufwRules.map((r, i) => {
        const prefix = numbered ? `[ ${i + 1}] ` : '';
        return `${prefix}${r.port.padEnd(26, ' ')} ${r.action.padEnd(11, ' ')} ${r.from}${r.comment ? ` # ${r.comment}` : ''}`;
      }),
    ];
    return lines.join('\n');
  }

  const nextServices = state.services.map((s) =>
    s.name === 'ufw.service'
      ? {
          ...s,
          status: (sub === 'disable' ? 'inactive' : 'active') as 'active' | 'inactive',
          pid: sub === 'disable' ? null : s.pid || 198,
        }
      : s,
  );

  if (sub === 'enable') {
    saveSystemServices({
      ...state,
      ufwEnabled: true,
      services: nextServices,
      journal: [...state.journal, { ts, unit: 'ufw', level: 'info', message: 'Firewall is active and enabled on system startup' }],
    });
    return 'Firewall is active and enabled on system startup';
  }

  if (sub === 'disable') {
    saveSystemServices({
      ...state,
      ufwEnabled: false,
      services: nextServices,
      journal: [...state.journal, { ts, unit: 'ufw', level: 'warn', message: 'Firewall stopped and disabled on system startup' }],
    });
    return 'Firewall stopped and disabled on system startup';
  }

  if (sub === 'allow' || sub === 'deny') {
    const portArg = args[1];
    if (!portArg) return `uso: ufw ${sub} <porta[/tcp|udp]>`;
    const action = sub === 'allow' ? 'ALLOW' : 'DENY';
    const filtered = state.ufwRules.filter((r) => r.port.toLowerCase() !== portArg.toLowerCase());
    const nextRules: UfwRule[] = [
      ...filtered,
      {
        id: `rule_${Date.now().toString(36)}`,
        port: portArg,
        action,
        from: 'Anywhere',
      },
    ];
    saveSystemServices({
      ...state,
      ufwRules: nextRules,
      journal: [...state.journal, { ts, unit: 'ufw', level: 'info', message: `Rule updated: ${portArg} ${action}` }],
    });
    return `Rule updated (${portArg} -> ${action})`;
  }

  if (sub === 'delete') {
    const target = args[1];
    if (!target) return 'uso: ufw delete <numero|porta>';
    const num = Number(target);
    let nextRules = state.ufwRules;
    if (!Number.isNaN(num) && num >= 1 && num <= state.ufwRules.length) {
      nextRules = state.ufwRules.filter((_, idx) => idx !== num - 1);
    } else {
      nextRules = state.ufwRules.filter((r) => r.port !== target);
    }
    saveSystemServices({
      ...state,
      ufwRules: nextRules,
      journal: [...state.journal, { ts, unit: 'ufw', level: 'warn', message: `Deleted rule ${target}` }],
    });
    return `Rule deleted (${target})`;
  }

  return 'uso: ufw [status [numbered]|enable|disable|allow <porta>|deny <porta>|delete <n>]';
}

export function runJournalctl(args: string[]): string {
  const state = loadSystemServices();
  if (args.includes('--clear') || args.includes('--vacuum')) {
    const ts = nowIsoShort();
    saveSystemServices({
      ...state,
      journal: [{ ts, unit: 'systemd-journald', level: 'info', message: 'Journal rotated and cleared.' }],
    });
    return 'Journal limpo.';
  }

  let limit = 25;
  let unitFilter: string | null = null;
  let levelFilter: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if ((a === '-n' || a === '--lines') && args[i + 1]) {
      const n = Number(args[++i]);
      if (!Number.isNaN(n) && n > 0) limit = n;
    } else if ((a === '-u' || a === '--unit') && args[i + 1]) {
      unitFilter = args[++i].replace(/\.service$/i, '').toLowerCase();
    } else if ((a === '-p' || a === '--priority') && args[i + 1]) {
      levelFilter = args[++i].toLowerCase();
    }
  }

  const filtered = state.journal.filter((entry) => {
    if (unitFilter && !entry.unit.toLowerCase().includes(unitFilter)) return false;
    if (levelFilter && entry.level !== levelFilter) return false;
    return true;
  });

  const slice = filtered.slice(-limit);
  if (slice.length === 0) return '-- No entries --';
  return slice
    .map((e) => `${e.ts} ubuntu-iphone ${e.unit}[${e.level.toUpperCase()}]: ${e.message}`)
    .join('\n');
}

export function runCrontab(args: string[]): string {
  const state = loadSystemServices();
  const sub = args[0] || '-l';

  if (sub === '-l') {
    if (state.cronJobs.length === 0) return 'no crontab for ubuntu';
    return [
      '# m h  dom mon dow   command',
      ...state.cronJobs.map(
        (c) => `${c.enabled ? '' : '# '}${c.schedule} ${c.command}`,
      ),
    ].join('\n');
  }

  if (sub === '-r') {
    saveSystemServices({ ...state, cronJobs: [] });
    return 'crontab removida para ubuntu';
  }

  if (sub === 'add' && args.length >= 3) {
    const schedule = args[1];
    const command = args.slice(2).join(' ');
    const nextJobs: CronJob[] = [
      ...state.cronJobs,
      { id: `cron_${Date.now().toString(36)}`, schedule, command, enabled: true },
    ];
    saveSystemServices({ ...state, cronJobs: nextJobs });
    appendJournal('cron', `Added job: ${schedule} ${command}`);
    return `Cron adicionado: ${schedule} ${command}`;
  }

  return 'uso: crontab [-l|-r|add "<agenda>" "<comando>"]';
}

export function getDmesgOutput(uptimeSec: number): string {
  return [
    `[    0.000000] Booting Linux on physical CPU 0x0000000000 (ARM64 iPhone Host)`,
    `[    0.000000] Linux version ${ISO_DATA.kernelVersion} (${ISO_DATA.distroName})`,
    `[    0.142108] Memory: 8388608K/8388608K available (Apple Silicon A-Series Mobile Bridge)`,
    `[    0.491022] squashfs: version 4.0 (${ISO_DATA.squashfsInodes} inodes mounted read-only)`,
    `[    0.812440] EXT4-fs (ios-vfs): mounted filesystem with ordered data mode (IndexedDB)`,
    `[    1.104912] systemd[1]: systemd ${ISO_DATA.systemdVersion} running in system mode`,
    `[    1.884201] wlan0: link becomes ready (1000Mb/s mobile bridge)`,
    `[${uptimeSec.toFixed(6).padStart(12, ' ')}] ubuntu-mobile: system healthy, ${ISO_DATA.totalPackages} ISO packages indexed`,
  ].join('\n');
}
