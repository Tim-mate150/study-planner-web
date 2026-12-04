import { describe, expect, it } from 'vitest';
import { createApiClient } from '../src/api.js';
import {
  buildGoalPayload,
  buildTaskPayload,
  escapeHtml,
  formatMinutes,
  formatStatus,
} from '../src/helpers.js';
import {
  DEFAULT_SERVER_URL,
  SERVER_URL_KEY,
  loadServerUrl,
  normalizeServerUrl,
  saveServerUrl,
} from '../src/storage.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => store.set(key, String(val)),
  };
}

describe('storage — сохранение и нормализация адреса сервера', () => {
  it('добавляет http:// и убирает лишние слэши', () => {
    expect(normalizeServerUrl('localhost:8000/')).toBe('http://localhost:8000');
    expect(normalizeServerUrl('https://api.example.com///')).toBe('https://api.example.com');
    expect(normalizeServerUrl('   ')).toBe('');
  });

  it('сохраняет и загружает адрес из localStorage', () => {
    const storage = createMemoryStorage();
    expect(loadServerUrl(storage)).toBe(DEFAULT_SERVER_URL);

    const saved = saveServerUrl('localhost:8001/', storage);
    expect(saved).toBe('http://localhost:8001');
    expect(storage.getItem(SERVER_URL_KEY)).toBe('http://localhost:8001');
    expect(loadServerUrl(storage)).toBe('http://localhost:8001');
  });

  it('выбрасывает ошибку при попытке сохранить пустой адрес', () => {
    const storage = createMemoryStorage();
    expect(() => saveServerUrl('   ', storage)).toThrow();
  });
});

describe('helpers — форматирование и валидация форм', () => {
  it('корректно форматирует минуты и часы', () => {
    expect(formatMinutes(0)).toBe('0 мин');
    expect(formatMinutes(45)).toBe('45 мин');
    expect(formatMinutes(60)).toBe('1 ч');
    expect(formatMinutes(95)).toBe('1 ч 35 мин');
  });

  it('возвращает русские подписи статусов и экранирует HTML', () => {
    expect(formatStatus('done')).toBe('Выполнено');
    expect(escapeHtml('<script>alert("x")</script>')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  });

  it('валидирует данные цели и задачи', () => {
    expect(buildGoalPayload({ title: '  Docker  ', targetDate: '' })).toEqual({
      title: 'Docker',
      description: '',
      target_date: null,
    });
    expect(() => buildGoalPayload({ title: '   ' })).toThrow();

    expect(buildTaskPayload({ title: 'Конспект', durationMinutes: '45' })).toEqual({
      title: 'Конспект',
      planned_date: null,
      duration_minutes: 45,
      status: 'todo',
      notes: '',
    });
    expect(() => buildTaskPayload({ title: 'Конспект', durationMinutes: 0 })).toThrow();
  });
});

describe('api — взаимодействие с REST API сервера', () => {
  it('формирует правильные запросы для списка задач с фильтрами и создания цели', async () => {
    const calls = [];
    const fakeFetch = async (url, options) => {
      calls.push({ url, options });
      return {
        ok: true,
        status: 200,
        json: async () => [],
      };
    };

    const api = createApiClient('localhost:8000', fakeFetch);
    await api.getAllTasks({ status: 'done', plannedDate: '2026-12-10' });
    await api.createGoal({ title: 'Тест', description: '', target_date: null });

    expect(calls[0].url).toBe('http://localhost:8000/tasks?status=done&planned_date=2026-12-10');
    expect(calls[1].url).toBe('http://localhost:8000/goals');
    expect(calls[1].options.method).toBe('POST');
  });

  it('обрабатывает статус 204 при удалении и ошибки сервера', async () => {
    const fakeFetch = async (url) => {
      if (url.endsWith('/goals/1')) {
        return { ok: true, status: 204 };
      }
      return {
        ok: false,
        status: 404,
        statusText: 'Not Found',
        json: async () => ({ detail: 'Не найдено' }),
      };
    };

    const api = createApiClient('http://localhost:8000', fakeFetch);
    expect(await api.deleteGoal(1)).toBeNull();
    await expect(api.deleteGoal(999)).rejects.toThrow('404');
  });
});
