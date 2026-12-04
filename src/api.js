import { normalizeServerUrl } from './storage.js';

/**
 * Создаёт простой клиент API для указанного адреса сервера.
 * Параметр fetchFn позволяет легко подменять fetch в автотестах.
 */
export function createApiClient(baseUrl, fetchFn = globalThis.fetch) {
  const cleanBase = normalizeServerUrl(baseUrl);
  if (!cleanBase) {
    throw new Error('Не указан адрес сервера');
  }

  async function request(path, options = {}) {
    const response = await fetchFn(`${cleanBase}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });

    if (response.status === 204) {
      return null;
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      const detail = data && data.detail ? JSON.stringify(data.detail) : response.statusText;
      throw new Error(`Ошибка сервера (${response.status}): ${detail}`);
    }

    return data;
  }

  return {
    checkHealth: () => request('/health'),
    getSummary: () => request('/summary'),

    getGoals: () => request('/goals'),
    createGoal: (payload) =>
      request('/goals', { method: 'POST', body: JSON.stringify(payload) }),
    updateGoal: (goalId, payload) =>
      request(`/goals/${goalId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    deleteGoal: (goalId) =>
      request(`/goals/${goalId}`, { method: 'DELETE' }),

    getGoalTasks: (goalId, status = '') => {
      const query = status ? `?status=${encodeURIComponent(status)}` : '';
      return request(`/goals/${goalId}/tasks${query}`);
    },
    createTask: (goalId, payload) =>
      request(`/goals/${goalId}/tasks`, { method: 'POST', body: JSON.stringify(payload) }),

    getAllTasks: ({ status = '', plannedDate = '' } = {}) => {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (plannedDate) params.set('planned_date', plannedDate);
      const qs = params.toString();
      return request(qs ? `/tasks?${qs}` : '/tasks');
    },
    updateTask: (taskId, payload) =>
      request(`/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    deleteTask: (taskId) =>
      request(`/tasks/${taskId}`, { method: 'DELETE' }),
  };
}
