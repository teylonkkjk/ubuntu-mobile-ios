import { ArrowRight, Calendar, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cancelNativeNotification, scheduleNativeNotification } from '../os/nativeSystem';
import { useUbuntu } from '../os/useUbuntuStore';

export type TaskStatus = 'todo' | 'doing' | 'done';

export interface TaskItem {
  id: string;
  title: string;
  status: TaskStatus;
  dueDate?: string;
  dueTime?: string;
  priority: 'low' | 'med' | 'high';
}

export const TASKS_STORAGE_KEY = 'ubuntu_tasks_v1';

export function loadTasks(): TaskItem[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TaskItem[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [
    { id: 't_1', title: 'Explorar Terminal Linux e compiladores', status: 'todo', priority: 'med' },
    { id: 't_2', title: 'Testar PC Remoto no notebook', status: 'doing', priority: 'high' },
  ];
}

export function TasksApp() {
  const { showToast } = useUbuntu();
  const [tasks, setTasks] = useState<TaskItem[]>(loadTasks);
  const [filter, setFilter] = useState<'all' | TaskStatus>('all');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<'low' | 'med' | 'high'>('med');

  useEffect(() => {
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
    } catch {}
  }, [tasks]);

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = `task_${Date.now().toString(36)}`;
    const cleanTitle = title.trim();
    setTasks((prev) => [
      {
        id,
        title: cleanTitle,
        status: 'todo',
        dueDate: dueDate || undefined,
        dueTime: dueTime || undefined,
        priority,
      },
      ...prev,
    ]);
    if (dueDate) {
      const targetTs = new Date(`${dueDate}T${dueTime || '09:00'}:00`).getTime();
      const delaySec = Math.round((targetTs - Date.now()) / 1000);
      if (Number.isFinite(delaySec) && delaySec > 5) {
        void scheduleNativeNotification({
          id: `ubuntu_task_${id}`,
          title: 'Lembrete Ubuntu',
          body: cleanTitle,
          delaySeconds: delaySec,
        });
      }
    }
    setTitle('');
    setDueDate('');
    setDueTime('');
    showToast('Tarefa adicionada!');
  };

  const cycleStatus = (id: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next: TaskStatus = t.status === 'todo' ? 'doing' : t.status === 'doing' ? 'done' : 'todo';
        if (next === 'done') {
          void cancelNativeNotification(`ubuntu_task_${id}`);
        }
        return { ...t, status: next };
      }),
    );
  };

  const visible = tasks.filter((t) => filter === 'all' || t.status === filter);
  const counts = {
    todo: tasks.filter((t) => t.status === 'todo').length,
    doing: tasks.filter((t) => t.status === 'doing').length,
    done: tasks.filter((t) => t.status === 'done').length,
  };

  const priorityColor = (p: TaskItem['priority']) =>
    p === 'high' ? '#EF4444' : p === 'med' ? '#F59E0B' : '#22C55E';

  const statusLabel = (s: TaskStatus) =>
    s === 'todo' ? 'A Fazer' : s === 'doing' ? 'Fazendo' : 'Concluída';

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 10, gap: 9 }}>
      <form onSubmit={addTask} className="yaru-card" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <input
          className="yaru-input"
          style={{ fontSize: 16 }}
          placeholder="Nova tarefa ou evento (ex: Estudar Rust)..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <input
            type="date"
            className="yaru-input"
            style={{ flex: 1, minWidth: 130, fontSize: 16 }}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <input
            type="time"
            className="yaru-input"
            style={{ width: 110, fontSize: 16 }}
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
          />
          <select
            className="yaru-input"
            style={{ width: 120, fontSize: 16 }}
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskItem['priority'])}
          >
            <option value="low">Baixa</option>
            <option value="med">Média</option>
            <option value="high">Alta</option>
          </select>
          <button type="submit" className="yaru-btn primary">
            <Plus size={14} /> Adicionar
          </button>
        </div>
      </form>

      <div style={{ display: 'flex', gap: 5, overflowX: 'auto', flexShrink: 0 }}>
        {[
          { id: 'all' as const, label: `Todas (${tasks.length})` },
          { id: 'todo' as const, label: `A Fazer (${counts.todo})` },
          { id: 'doing' as const, label: `Fazendo (${counts.doing})` },
          { id: 'done' as const, label: `Feitas (${counts.done})` },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            className={`yaru-btn ${filter === f.id ? 'primary' : ''}`}
            style={{ padding: '5px 9px', fontSize: 12, flexShrink: 0 }}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
        {visible.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 24, color: 'var(--yaru-text-dim)', fontSize: 13 }}>
            Nenhuma tarefa nesta aba.
          </div>
        ) : (
          visible.map((t) => (
            <div
              key={t.id}
              className="yaru-card"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                opacity: t.status === 'done' ? 0.72 : 1,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: priorityColor(t.priority), flexShrink: 0 }} />
                  <strong
                    style={{
                      fontSize: 13.5,
                      textDecoration: t.status === 'done' ? 'line-through' : 'none',
                    }}
                  >
                    {t.title}
                  </strong>
                </div>
                <div style={{ display: 'flex', gap: 8, fontSize: 11, color: 'var(--yaru-text-dim)', marginTop: 3 }}>
                  <span>{statusLabel(t.status)}</span>
                  {t.dueDate && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Calendar size={11} /> {t.dueDate}{t.dueTime ? ` ${t.dueTime}` : ''}
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                <button
                  type="button"
                  className="yaru-btn primary"
                  style={{ padding: '5px 8px', fontSize: 11 }}
                  onClick={() => cycleStatus(t.id)}
                  title="Avançar status"
                >
                  {t.status === 'done' ? <CheckCircle2 size={13} /> : <ArrowRight size={13} />}
                  {t.status === 'todo' ? 'Iniciar' : t.status === 'doing' ? 'Concluir' : 'Reabrir'}
                </button>
                <button
                  type="button"
                  className="yaru-btn"
                  style={{ padding: '5px 7px' }}
                  onClick={() => {
                    void cancelNativeNotification(`ubuntu_task_${t.id}`);
                    setTasks((p) => p.filter((x) => x.id !== t.id));
                  }}
                >
                  <Trash2 size={13} color="#EF4444" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
