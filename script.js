/* Gotham Task Manager JS
   - localStorage persistence
   - notifications: early warning + at-deadline
   - UI updates + counts
*/

const taskInput = document.getElementById('taskInput');
const deadlineInput = document.getElementById('deadlineInput');
const addBtn = document.getElementById('addBtn');
const missionList = document.getElementById('missionList');
const emptyState = document.getElementById('emptyState');
const totalCountEl = document.getElementById('totalCount');
const pendingCountEl = document.getElementById('pendingCount');
const completedCountEl = document.getElementById('completedCount');

// how many minutes before deadline to warn
const EARLY_WARNING_MINUTES = 5;

// check interval (ms) - 30s is a reasonable balance between timely alerts and efficiency
const CHECK_INTERVAL_MS = 30 * 1000;

addBtn.addEventListener('click', onAdd);
deadlineInput.addEventListener('keydown', e => { if(e.key === 'Enter') onAdd(); });
taskInput.addEventListener('keydown', e => { if(e.key === 'Enter') onAdd(); });

window.addEventListener('load', () => {
  requestNotificationPermission();
  renderFromStorage();
  setInterval(checkDeadlinesAndNotify, CHECK_INTERVAL_MS);
});

// --- Storage helpers ---
function loadTasks() {
  return JSON.parse(localStorage.getItem('gotham_tasks') || '[]');
}
function saveTasks(tasks) {
  localStorage.setItem('gotham_tasks', JSON.stringify(tasks));
}

// --- Add task ---
function onAdd() {
  const text = taskInput.value.trim();
  const deadlineISO = deadlineInput.value;
  if (!text || !deadlineISO) return;

  const now = new Date();
  const task = {
    id: 't_' + Date.now(),
    text,
    createdAt: now.toISOString(),
    deadline: new Date(deadlineISO).toISOString(),
    completed: false,
    notifiedEarly: false,
    notifiedAtDeadline: false
  };

  const tasks = loadTasks();
  tasks.unshift(task); // newest at top
  saveTasks(tasks);

  taskInput.value = '';
  deadlineInput.value = '';
  renderFromStorage();
}

// --- Render UI ---
function renderFromStorage() {
  const tasks = loadTasks();
  missionList.innerHTML = '';

  if (tasks.length === 0) {
    emptyState.style.display = 'block';
  } else {
    emptyState.style.display = 'none';
    tasks.forEach(task => {
      missionList.appendChild(createMissionElement(task));
    });
  }
  updateCounts(tasks);
}

function updateCounts(tasks) {
  totalCountEl.textContent = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const pending = tasks.length - completed;
  pendingCountEl.textContent = pending;
  completedCountEl.textContent = completed;
}

// --- Create mission DOM ---
function createMissionElement(task) {
  const li = document.createElement('li');
  li.className = 'mission-item';
  if (task.completed) li.classList.add('completed');

  const left = document.createElement('div');
  left.className = 'mission-left';

  const title = document.createElement('div');
  title.className = 'mission-title';
  title.textContent = task.text;

  const meta = document.createElement('div');
  meta.className = 'mission-meta';

  const created = new Date(task.createdAt).toLocaleString();
  const deadlineDate = new Date(task.deadline);
  const deadlineDisplay = deadlineDate.toLocaleString();

  // choose color for deadline
  const now = new Date();
  const diff = deadlineDate - now;
  let deadlineClass = 'deadline-ok', deadlineLabel = 'OK';
  if (diff < 0) { deadlineClass = 'deadline-over'; deadlineLabel = 'Overdue'; }
  else if (diff < (24 * 60 * 60 * 1000)) { deadlineClass = 'deadline-close'; deadlineLabel = 'Soon'; }

  meta.innerHTML = `Created: ${created} • <span class="${deadlineClass}">Deadline: ${deadlineDisplay}</span>`;

  left.appendChild(title);
  left.appendChild(meta);

  const controls = document.createElement('div');
  controls.className = 'mission-controls';

  const completeBtn = document.createElement('button');
  completeBtn.className = 'btn-small btn-complete';
  completeBtn.textContent = task.completed ? 'Unmark' : 'Complete';
  completeBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    toggleComplete(task.id);
  });

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'btn-small btn-delete';
  deleteBtn.textContent = 'Delete';
  deleteBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    deleteTask(task.id);
  });

  controls.appendChild(completeBtn);
  controls.appendChild(deleteBtn);

  li.appendChild(left);
  li.appendChild(controls);

  return li;
}

// --- Toggle complete ---
function toggleComplete(id) {
  const tasks = loadTasks();
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  t.completed = !t.completed;
  saveTasks(tasks);
  renderFromStorage();
}

// --- Delete ---
function deleteTask(id) {
  let tasks = loadTasks();
  tasks = tasks.filter(t => t.id !== id);
  saveTasks(tasks);
  renderFromStorage();
}

// --- Notifications ---
function requestNotificationPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().then(p => console.log('Notifications:', p));
  }
}
function sendNotification(title, body) {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  const n = new Notification(title, {
    body,
    icon: '', // optional — leave empty or set to an accessible image URL
    badge: ''
  });
  // optional: focus window when notification clicked
  n.onclick = () => window.focus();
}

// Check deadlines & send early/at-deadline notifications
function checkDeadlinesAndNotify() {
  const now = new Date();
  const earlyMs = EARLY_WARNING_MINUTES * 60 * 1000;
  let changed = false;

  const tasks = loadTasks();
  tasks.forEach(task => {
    if (task.completed) return;

    const dl = new Date(task.deadline);

    // early warning
    if (!task.notifiedEarly && (dl - now) <= earlyMs && (dl - now) > 0) {
      sendNotification('⏳ Mission Warning', `${task.text} — deadline in ${EARLY_WARNING_MINUTES} minutes`);
      task.notifiedEarly = true;
      changed = true;
    }

    // at-deadline
    if (!task.notifiedAtDeadline && dl - now <= 0) {
      sendNotification('⏰ Mission Deadline', `${task.text} — deadline reached`);
      task.notifiedAtDeadline = true;
      changed = true;
    }
  });

  if (changed) saveTasks(tasks);
}

// run an initial immediate check on load
setTimeout(checkDeadlinesAndNotify, 1000);
