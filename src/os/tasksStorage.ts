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
