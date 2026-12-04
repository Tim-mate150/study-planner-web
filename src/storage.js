export const SERVER_URL_KEY = 'study_planner_server_url';
export const DEFAULT_SERVER_URL = 'http://localhost:8000';

/**
 * Приводит введённый пользователем адрес к нормальному виду:
 * например, "localhost:8000/" -> "http://localhost:8000".
 */
export function normalizeServerUrl(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return '';
  }

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `http://${trimmed}`;

  return withProtocol.replace(/\/+$/, '');
}

/** Читает сохранённый адрес сервера из localStorage. */
export function loadServerUrl(storage = globalThis.localStorage) {
  if (!storage) {
    return DEFAULT_SERVER_URL;
  }
  const saved = storage.getItem(SERVER_URL_KEY);
  return saved ? normalizeServerUrl(saved) : DEFAULT_SERVER_URL;
}

/** Сохраняет адрес сервера в localStorage. */
export function saveServerUrl(rawUrl, storage = globalThis.localStorage) {
  const normalized = normalizeServerUrl(rawUrl);
  if (!normalized) {
    throw new Error('Введите адрес сервера, например localhost:8000');
  }
  if (storage) {
    storage.setItem(SERVER_URL_KEY, normalized);
  }
  return normalized;
}
