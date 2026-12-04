export const STATUS_LABELS = {
  todo: 'К выполнению',
  in_progress: 'В процессе',
  done: 'Выполнено',
};

/** Форматирует минуты в удобный вид: 45 -> "45 мин", 90 -> "1 ч 30 мин". */
export function formatMinutes(totalMinutes) {
  const mins = Number(totalMinutes) || 0;
  if (mins < 60) {
    return `${mins} мин`;
  }
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`;
}

/** Возвращает русскую подпись статуса задачи. */
export function formatStatus(status) {
  return STATUS_LABELS[status] || status;
}

/** Экранирует HTML-символы, чтобы пользовательский текст безопасно выводился на странице. */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Формирует тело запроса для создания учебной цели и проверяет обязательные поля. */
export function buildGoalPayload({ title, description = '', targetDate = '' }) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) {
    throw new Error('Укажите название учебной цели');
  }
  return {
    title: cleanTitle,
    description: String(description || '').trim(),
    target_date: targetDate ? String(targetDate).trim() : null,
  };
}

/** Формирует тело запроса для создания задачи и проверяет длительность. */
export function buildTaskPayload({
  title,
  plannedDate = '',
  durationMinutes = '',
  status = 'todo',
  notes = '',
}) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) {
    throw new Error('Укажите название задачи');
  }

  let duration = null;
  const rawDuration = durationMinutes === null || durationMinutes === undefined
    ? ''
    : String(durationMinutes).trim();

  if (rawDuration !== '') {
    duration = Number(rawDuration);
    if (!Number.isInteger(duration) || duration <= 0 || duration > 1440) {
      throw new Error('Длительность должна быть целым числом от 1 до 1440 минут');
    }
  }

  return {
    title: cleanTitle,
    planned_date: plannedDate ? String(plannedDate).trim() : null,
    duration_minutes: duration,
    status,
    notes: String(notes || '').trim(),
  };
}
