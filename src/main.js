import { createApiClient } from './api.js';
import {
  buildGoalPayload,
  buildTaskPayload,
  escapeHtml,
  formatMinutes,
  formatStatus,
} from './helpers.js';
import { loadServerUrl, saveServerUrl } from './storage.js';

let api = null;
let activeTab = 'goals';
let goalsCache = [];

// Элементы страницы
const serverForm = document.getElementById('server-form');
const serverInput = document.getElementById('server-url');
const statusBadge = document.getElementById('connection-status');
const errorBanner = document.getElementById('error-banner');

const statGoals = document.getElementById('stat-goals');
const statTasks = document.getElementById('stat-tasks');
const statProgress = document.getElementById('stat-progress');
const statTime = document.getElementById('stat-time');

const goalForm = document.getElementById('goal-form');
const goalsList = document.getElementById('goals-list');
const allTasksList = document.getElementById('all-tasks-list');

const filterStatus = document.getElementById('filter-status');
const filterDate = document.getElementById('filter-date');
const filterReset = document.getElementById('filter-reset');

function showError(message) {
  errorBanner.textContent = message;
  errorBanner.classList.remove('hidden');
}

function clearError() {
  errorBanner.textContent = '';
  errorBanner.classList.add('hidden');
}

function setConnectionStatus(ok, text) {
  statusBadge.textContent = text;
  statusBadge.className = `status-badge ${ok ? 'status-ok' : 'status-err'}`;
}

function renderSummary(summary) {
  statGoals.textContent = String(summary.total_goals);
  statTasks.textContent = `${summary.completed_tasks} / ${summary.total_tasks}`;
  statProgress.textContent = `${summary.progress_percent}%`;
  statTime.textContent = `${formatMinutes(summary.completed_minutes)} / ${formatMinutes(summary.total_minutes)}`;
}

function renderTaskRow(task, goalTitle = '') {
  const isDone = task.status === 'done';
  const notesPart = task.notes ? `<div class="goal-meta">${escapeHtml(task.notes)}</div>` : '';
  const metaParts = [];
  if (task.duration_minutes) metaParts.push(formatMinutes(task.duration_minutes));
  if (task.planned_date) metaParts.push(`Дата: ${escapeHtml(task.planned_date)}`);
  if (goalTitle) metaParts.push(`Цель: ${escapeHtml(goalTitle)}`);
  const metaLine = metaParts.join(' • ');

  return `
    <div class="task-item ${isDone ? 'done' : ''}" data-task-id="${task.id}">
      <div>
        <div class="task-title"><strong>${escapeHtml(task.title)}</strong></div>
        <div class="goal-meta">${metaLine}</div>
        ${notesPart}
      </div>
      <div class="task-controls">
        <select class="task-status-select" data-task-id="${task.id}" aria-label="Статус задачи">
          <option value="todo" ${task.status === 'todo' ? 'selected' : ''}>${formatStatus('todo')}</option>
          <option value="in_progress" ${task.status === 'in_progress' ? 'selected' : ''}>${formatStatus('in_progress')}</option>
          <option value="done" ${task.status === 'done' ? 'selected' : ''}>${formatStatus('done')}</option>
        </select>
        <button type="button" class="btn btn-danger delete-task-btn" data-task-id="${task.id}">Удалить</button>
      </div>
    </div>
  `;
}

function renderGoals(goals, tasksByGoal) {
  if (goals.length === 0) {
    goalsList.innerHTML = '<div class="card empty-state">Учебных целей пока нет. Добавьте первую цель выше.</div>';
    return;
  }

  goalsList.innerHTML = goals
    .map((goal) => {
      const tasks = tasksByGoal.get(goal.id) || [];
      const deadline = goal.target_date ? `Дедлайн: ${escapeHtml(goal.target_date)} • ` : '';
      const desc = goal.description ? `<p class="goal-meta">${escapeHtml(goal.description)}</p>` : '';
      const tasksHtml = tasks.length
        ? tasks.map((task) => renderTaskRow(task)).join('')
        : '<div class="goal-meta">Задач пока нет.</div>';

      return `
        <article class="card" data-goal-id="${goal.id}">
          <div class="goal-header">
            <div>
              <h3 class="goal-title">${escapeHtml(goal.title)}</h3>
              ${desc}
              <div class="goal-meta">
                ${deadline}Выполнено: ${goal.completed_tasks} из ${goal.total_tasks} (${goal.progress_percent}%) •
                Время: ${formatMinutes(goal.completed_minutes)} / ${formatMinutes(goal.total_minutes)}
              </div>
            </div>
            <button type="button" class="btn btn-danger delete-goal-btn" data-goal-id="${goal.id}">Удалить цель</button>
          </div>

          <div class="progress-bar">
            <div class="progress-fill" style="width: ${goal.progress_percent}%"></div>
          </div>

          <div class="goal-tasks">${tasksHtml}</div>

          <form class="task-form" data-goal-id="${goal.id}">
            <input name="title" type="text" placeholder="Новая задача / занятие" required maxlength="200" />
            <input name="date" type="date" aria-label="Дата занятия" />
            <input name="duration" type="number" min="1" max="1440" placeholder="Мин (опц.)" title="Длительность в минутах (необязательно)" />
            <button type="submit" class="btn btn-secondary">Добавить задачу</button>
          </form>
        </article>
      `;
    })
    .join('');
}

function renderAllTasks(tasks) {
  if (tasks.length === 0) {
    allTasksList.innerHTML = '<div class="card empty-state">Задач по выбранным фильтрам нет.</div>';
    return;
  }

  const goalTitles = new Map(goalsCache.map((g) => [g.id, g.title]));
  allTasksList.innerHTML = `
    <div class="card">
      ${tasks.map((task) => renderTaskRow(task, goalTitles.get(task.goal_id) || '')).join('')}
    </div>
  `;
}

async function refreshData() {
  if (!api) return;
  clearError();
  try {
    const [summary, goals, allTasks] = await Promise.all([
      api.getSummary(),
      api.getGoals(),
      api.getAllTasks(),
    ]);

    goalsCache = goals;
    renderSummary(summary);

    const tasksByGoal = new Map();
    for (const task of allTasks) {
      if (!tasksByGoal.has(task.goal_id)) {
        tasksByGoal.set(task.goal_id, []);
      }
      tasksByGoal.get(task.goal_id).push(task);
    }
    renderGoals(goals, tasksByGoal);

    if (activeTab === 'tasks') {
      await refreshFilteredTasks();
    }
  } catch (err) {
    showError(err.message);
  }
}

async function refreshFilteredTasks() {
  if (!api) return;
  clearError();
  try {
    const tasks = await api.getAllTasks({
      status: filterStatus.value,
      plannedDate: filterDate.value,
    });
    renderAllTasks(tasks);
  } catch (err) {
    showError(err.message);
  }
}

async function connectToServer(rawUrl) {
  clearError();
  try {
    const normalized = saveServerUrl(rawUrl);
    serverInput.value = normalized;
    api = createApiClient(normalized);

    await api.checkHealth();
    setConnectionStatus(true, `Подключено: ${normalized}`);
    await refreshData();
  } catch (err) {
    setConnectionStatus(false, 'Нет соединения с сервером');
    showError(`Не удалось подключиться к серверу. Убедитесь, что Docker-контейнер запущен. (${err.message})`);
  }
}

// Обработчики событий
serverForm.addEventListener('submit', (event) => {
  event.preventDefault();
  connectToServer(serverInput.value);
});

goalForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!api) return;
  clearError();
  try {
    const payload = buildGoalPayload({
      title: document.getElementById('goal-title').value,
      description: document.getElementById('goal-description').value,
      targetDate: document.getElementById('goal-date').value,
    });
    await api.createGoal(payload);
    goalForm.reset();
    await refreshData();
  } catch (err) {
    showError(err.message);
  }
});

// Делегирование событий для создания задач, смены статусов и удаления
document.addEventListener('submit', async (event) => {
  const form = event.target.closest('.task-form');
  if (!form || !api) return;
  event.preventDefault();
  clearError();
  try {
    const goalId = Number(form.dataset.goalId);
    const payload = buildTaskPayload({
      title: form.elements.title.value,
      plannedDate: form.elements.date.value,
      durationMinutes: form.elements.duration.value,
    });
    await api.createTask(goalId, payload);
    form.reset();
    await refreshData();
  } catch (err) {
    showError(err.message);
  }
});

document.addEventListener('change', async (event) => {
  const select = event.target.closest('.task-status-select');
  if (!select || !api) return;
  clearError();
  try {
    const taskId = Number(select.dataset.taskId);
    await api.updateTask(taskId, { status: select.value });
    await refreshData();
  } catch (err) {
    showError(err.message);
  }
});

document.addEventListener('click', async (event) => {
  const delGoalBtn = event.target.closest('.delete-goal-btn');
  if (delGoalBtn && api) {
    clearError();
    try {
      await api.deleteGoal(Number(delGoalBtn.dataset.goalId));
      await refreshData();
    } catch (err) {
      showError(err.message);
    }
    return;
  }

  const delTaskBtn = event.target.closest('.delete-task-btn');
  if (delTaskBtn && api) {
    clearError();
    try {
      await api.deleteTask(Number(delTaskBtn.dataset.taskId));
      await refreshData();
    } catch (err) {
      showError(err.message);
    }
    return;
  }

  const tabBtn = event.target.closest('.tab-btn');
  if (tabBtn) {
    activeTab = tabBtn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });
    document.getElementById('tab-goals').classList.toggle('hidden', activeTab !== 'goals');
    document.getElementById('tab-tasks').classList.toggle('hidden', activeTab !== 'tasks');
    if (activeTab === 'tasks') {
      await refreshFilteredTasks();
    }
  }
});

filterStatus.addEventListener('change', refreshFilteredTasks);
filterDate.addEventListener('change', refreshFilteredTasks);
filterReset.addEventListener('click', () => {
  filterStatus.value = '';
  filterDate.value = '';
  refreshFilteredTasks();
});

// Автоматическое подключение при открытии страницы с адресом из localStorage
const initialUrl = loadServerUrl();
serverInput.value = initialUrl;
connectToServer(initialUrl);
