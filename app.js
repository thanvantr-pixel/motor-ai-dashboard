
const REFRESH_MS = 20000;

let temperatureChart;
let vibrationChart;
let currentChart;

const $ = (id) => document.getElementById(id);

function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || value === '') return '—';

  const number = Number(value);

  return Number.isFinite(number) ? number.toFixed(digits) : '—';
}

// Three-level sensor health classification.
// Thresholds are configurable here and should be validated against motor specifications.
const SENSOR_LIMITS = {
  temperature: { warning: 35, critical: 45 },
  vibration: { warning: 0.50, critical: 2.00 },
  current: { warning: 2.60, critical: 3.00 },
  rpm: { critical: 3000 }
};

function getSensorStatus(sensor, rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return { label: 'NO DATA', level: 'neutral' };
  }

  const value = Number(rawValue);
  if (!Number.isFinite(value)) {
    return { label: 'NO DATA', level: 'neutral' };
  }

  const limits = SENSOR_LIMITS[sensor];

  if (sensor === 'rpm') {
    // RPM has no permanent Healthy badge; show a badge only above the critical limit.
    return value > limits.critical
      ? { label: 'CRITICAL', level: 'critical' }
      : null;
  }

  if (value > limits.critical) {
    return { label: 'CRITICAL', level: 'critical' };
  }

  if (value >= limits.warning) {
    return { label: 'WARNING', level: 'warning' };
  }

  return { label: 'HEALTHY', level: 'healthy' };
}

function updateSensorStatus(elementId, sensor, value) {
  const element = $(elementId);
  if (!element) return;

  const status = getSensorStatus(sensor, value);

  if (!status) {
    element.textContent = '';
    element.className = '';
    element.hidden = true;
    return;
  }

  element.hidden = false;
  element.textContent = status.label;
  element.className = `status-badge status-${status.level}`;
}

function updateAllSensorStatuses(reading) {
  updateSensorStatus('temperature-status', 'temperature', reading.field1);
  updateSensorStatus('vibration-status', 'vibration', reading.field2);
  updateSensorStatus('current-status', 'current', reading.field3);
  updateSensorStatus('rpm-status', 'rpm', reading.field4);
}

function formatTime(value) {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'medium'
      });
}

function showToast(message) {
  const toast = $('toast');

  toast.textContent = message;
  toast.classList.add('show');

  setTimeout(() => toast.classList.remove('show'), 2800);
}

// Chart appearance
function chartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,

    interaction: {
      intersect: false,
      mode: 'index'
    },

    plugins: {
      legend: {
        display: false
      },

      tooltip: {
        backgroundColor: '#172b27',
        titleColor: '#ffffff',
        bodyColor: '#e5eee9',
        padding: 11,
        cornerRadius: 8
      }
    },

    scales: {
      x: {
        ticks: {
          color: '#8b9691',
          maxTicksLimit: 6,
          font: { size: 10 }
        },
        grid: { display: false },
        border: { display: false }
      },

      y: {
        ticks: {
          color: '#8b9691',
          font: { size: 10 }
        },
        grid: { color: '#edf0ed' },
        border: { display: false }
      }
    }
  };
}

function makeDataset(color, fill) {
  return {
    data: [],
    borderColor: color,
    backgroundColor: fill,
    fill: true,
    tension: 0.36,
    pointRadius: 0,
    pointHoverRadius: 4,
    borderWidth: 2.5,
    spanGaps: false
  };
}

// Create all three sensor graphs
function createCharts() {
  const common = chartOptions();

  temperatureChart = new Chart($('temperature-chart'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        makeDataset('#25a98a', 'rgba(37,169,138,.10)')
      ]
    },
    options: common
  });

  vibrationChart = new Chart($('vibration-chart'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        makeDataset('#7186e8', 'rgba(113,134,232,.10)')
      ]
    },
    options: common
  });

  currentChart = new Chart($('current-chart'), {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        makeDataset('#e6a15c', 'rgba(230,161,92,.12)')
      ]
    },
    options: common
  });
}

function updateChart(chart, labels, values) {
  chart.data.labels = labels;
  chart.data.datasets[0].data = values;
  chart.update();
}

// Device data freshness indicator
function setDeviceStatus(latestDate) {
  const ageMs = latestDate
    ? Date.now() - new Date(latestDate).getTime()
    : Infinity;

  const fresh = ageMs >= 0 && ageMs <= 120000;

  $('side-status').textContent = fresh
    ? 'Receiving recent data'
    : 'No recent data';

  $('last-updated').textContent = latestDate
    ? formatTime(latestDate)
    : 'No readings received';

  const dot = document.querySelector('.device-mini .pulse-dot');

  dot.style.background = fresh
    ? 'var(--green)'
    : 'var(--amber)';

  dot.style.boxShadow = fresh
    ? '0 0 10px #31a98255'
    : '0 0 10px #e6a15c55';

  const cloudDot = document.querySelector(
    '.cloud-pill .pulse-dot'
  );

  if (cloudDot) {
    cloudDot.style.background = fresh
      ? 'var(--green)'
      : 'var(--amber)';
  }
}

// Recent sensor readings table
function renderReadings(feeds) {
  const body = $('readings-body');

  $('reading-count').textContent =
    `${feeds.length} records`;

  if (!feeds.length) {
    body.innerHTML = `
      <tr>
        <td colspan="5" class="empty-cell">
          No readings found in this channel.
        </td>
      </tr>`;
    return;
  }

  // Show every reading returned by the API (currently the latest 30),
  // newest first, so the user can scroll through the history.
  body.innerHTML = feeds
    .slice()
    .reverse()
    .map(feed => `
      <tr>
        <td>${formatTime(feed.created_at)}</td>
        <td>${formatNumber(feed.field1)} °C</td>
        <td>${formatNumber(feed.field2, 3)} G</td>
        <td>${formatNumber(feed.field3, 3)} A</td>
        <td>${formatNumber(feed.field4, 0)} RPM</td>
      </tr>
    `)
    .join('');
}

// V1.6 — critical-only service notifications and Gmail draft composer
const SERVICE_STORAGE_KEY = 'circulink_service_requests_v16';

function readServiceRequests() {
  try { return JSON.parse(localStorage.getItem(SERVICE_STORAGE_KEY) || '[]'); }
  catch { return []; }
}

function saveServiceRequests(items) {
  localStorage.setItem(SERVICE_STORAGE_KEY, JSON.stringify(items.slice(-5)));
}

function findCriticalFault(reading) {
  const checks = [
    { name: 'Temperature', value: Number(reading.field1), limit: SENSOR_LIMITS.temperature.critical, unit: '°C' },
    { name: 'Vibration', value: Number(reading.field2), limit: SENSOR_LIMITS.vibration.critical, unit: 'G' },
    { name: 'Current', value: Number(reading.field3), limit: SENSOR_LIMITS.current.critical, unit: 'A' },
    { name: 'RPM', value: Number(reading.field4), limit: SENSOR_LIMITS.rpm.critical, unit: 'RPM' }
  ];
  return checks.filter(item => Number.isFinite(item.value) && item.value > item.limit);
}

function checkCriticalServiceRequest(reading) {
  const faults = findCriticalFault(reading);
  if (!faults.length) return;
  const key = String(reading.entry_id || reading.created_at);
  const requests = readServiceRequests();
  if (requests.some(item => item.key === key)) return;

  requests.push({
    key,
    createdAt: reading.created_at,
    faults,
    readings: {
      temperature: reading.field1,
      vibration: reading.field2,
      current: reading.field3,
      rpm: reading.field4
    },
    status: 'pending'
  });
  saveServiceRequests(requests);
  renderServiceRequests();
  showToast('Critical condition detected. Service request created.');
}

function renderServiceRequests() {
  const list = $('service-notifications');
  if (!list) return;
  const requests = readServiceRequests().slice(-5).reverse();
  if (!requests.length) {
    list.innerHTML = '<p class="service-empty">No critical service notifications. Circulink will alert you only when a critical limit is exceeded.</p>';
    return;
  }

  list.innerHTML = requests.map(item => {
    const faultText = item.faults.map(f => `${f.name}: ${f.value} ${f.unit} (limit ${f.limit} ${f.unit})`).join('; ');
    const actions = item.status === 'pending'
      ? `<button class="service-action accept" data-service-action="accept" data-service-key="${item.key}">Accept</button><button class="service-action decline" data-service-action="decline" data-service-key="${item.key}">Decline</button>`
      : `<span class="service-state ${item.status}">${item.status === 'accepted' ? 'Accepted' : 'Declined'}</span>`;
    return `<article class="service-notice">
      <div class="service-notice-head"><strong>Critical service request · MTR-001</strong><span class="service-time">${formatTime(item.createdAt)}</span></div>
      <p>${faultText}</p><div class="service-notice-actions">${actions}</div>
    </article>`;
  }).join('');
}

function showWorkspacePage(page) {
  const main = $('main-content');
  const mailPage = page === 'mail';
  Array.from(main.children).forEach(child => {
    if (child.classList.contains('topbar') || child.classList.contains('toast')) {
      child.hidden = false;
    } else if (child.id === 'service-mail-panel') {
      child.hidden = !mailPage;
    } else {
      child.hidden = mailPage;
    }
  });
  $('nav-service-center').classList.toggle('active', !mailPage);
  $('nav-mail-service').classList.toggle('active', mailPage);
  if (mailPage) {
    history.replaceState(null, '', '#service-mail-panel');
    showWorkspacePage('mail');
  } else {
    history.replaceState(null, '', '#service-center');
    $('service-center').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function acceptServiceRequest(key) {
  const requests = readServiceRequests();
  const item = requests.find(request => request.key === key);
  if (!item) return;
  item.status = 'accepted';
  saveServiceRequests(requests);
  renderServiceRequests();
  const faultText = item.faults.map(f => `${f.name}: ${f.value} ${f.unit} (critical limit: ${f.limit} ${f.unit})`).join('\\n');
  $('service-subject').value = 'Critical Maintenance Request – MTR-001';
  $('service-message').value = `Dear Service Team,\\n\\nCirculink has detected a critical condition in equipment MTR-001 (DC Gear Motor).\\n\\nDetected condition:\\n${faultText}\\n\\nLatest sensor readings:\\nTemperature: ${item.readings.temperature} °C\\nVibration: ${item.readings.vibration} G\\nCurrent: ${item.readings.current} A\\nRPM: ${item.readings.rpm}\\n\\nRecorded at: ${formatTime(item.createdAt)}\\n\\nPlease inspect the equipment and advise on the required maintenance.\\n\\nRegards,\\nCirculink Monitoring System`;
  $('service-mail-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}


function clearServiceMail() {
  $('service-recipient').value = '';
  $('service-subject').value = 'Maintenance Request – MTR-001';
  $('service-message').value = '';
  showToast('Mail fields cleared.');
}

function openGmailDraft() {
  const to = $('service-recipient').value.trim();
  const subject = $('service-subject').value.trim();
  const body = $('service-message').value;
  const url = 'https://mail.google.com/mail/?view=cm&fs=1'
    + '&to=' + encodeURIComponent(to)
    + '&su=' + encodeURIComponent(subject)
    + '&body=' + encodeURIComponent(body);
  window.open(url, '_blank', 'noopener,noreferrer');
}

// Fetch live ThingSpeak data
async function loadData() {
  $('refresh-btn').textContent = '…';

  try {
    const response = await fetch('/api/data', {
      cache: 'no-store'
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(
        payload.error || 'Could not load ThingSpeak data'
      );
    }

    const feeds = (payload.feeds || [])
      .filter(feed => feed.created_at);

    if (!feeds.length) {
      throw new Error(
        'The ThingSpeak channel has no readings yet.'
      );
    }

    const latest = feeds[feeds.length - 1];

    // Update current measurements
    $('temperature-value').textContent =
      formatNumber(latest.field1);

    $('vibration-value').textContent =
      formatNumber(latest.field2, 3);

    $('current-value').textContent =
      formatNumber(latest.field3, 3);

    $('rpm-value').textContent =
      formatNumber(latest.field4, 0);

    // Update live health badges from the same latest ThingSpeak reading.
    updateAllSensorStatuses(latest);
    checkCriticalServiceRequest(latest);

    // Prepare graph labels
    const labels = feeds.map(feed =>
      new Date(feed.created_at).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })
    );

    // Temperature graph - ThingSpeak Field 1
    updateChart(
      temperatureChart,
      labels,
      feeds.map(feed =>
        feed.field1 === null || feed.field1 === ''
          ? null
          : Number(feed.field1)
      )
    );

    // Vibration graph - ThingSpeak Field 2
    updateChart(
      vibrationChart,
      labels,
      feeds.map(feed =>
        feed.field2 === null || feed.field2 === ''
          ? null
          : Number(feed.field2)
      )
    );

    // Current graph - ThingSpeak Field 3
    updateChart(
      currentChart,
      labels,
      feeds.map(feed =>
        feed.field3 === null || feed.field3 === ''
          ? null
          : Number(feed.field3)
      )
    );

    // Update readings table and device status
    renderReadings(feeds);
    setDeviceStatus(latest.created_at);

  } catch (error) {
    $('side-status').textContent = 'Connection issue';

    showToast(error.message);

    console.error(error);

  } finally {
    $('refresh-btn').textContent = '↻';
  }
}

// Generative AI analysis
async function runAIAnalysis() {
  const button = $('ai-analyze-btn');
  const result = $('ai-result');

  const question = $('ai-question').value.trim();

  button.disabled = true;
  button.textContent = 'Analysing…';

  result.innerHTML = `
    <div class="ai-placeholder">
      Reviewing recent sensor readings…
    </div>`;

  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify({ question })
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(
        payload.error || 'AI analysis failed'
      );
    }

    // Render formatted and sanitized AI response
    const content = document.createElement('div');

    content.className = 'ai-response-text';

    const aiText =
      payload.analysis || 'The AI returned no analysis.';

    if (window.marked && window.DOMPurify) {
      content.innerHTML = DOMPurify.sanitize(
        marked.parse(aiText)
      );
    } else {
      content.textContent = aiText;
    }

    result.replaceChildren(content);

    const meta = document.createElement('div');

    meta.className = 'ai-meta';

    meta.textContent =
      `Based on ${payload.readingsUsed || 0} recent ThingSpeak readings. AI output may be inaccurate.`;

    result.appendChild(meta);

  } catch (error) {
    result.innerHTML = '';

    const message = document.createElement('div');

    message.className = 'ai-error';
    message.textContent = error.message;

    result.appendChild(message);

  } finally {
    button.disabled = false;
    button.textContent = '✦ Analyse readings';
  }
}

// Authentication and dashboard startup
let dashboardStarted = false;

function startDashboard() {
  if (dashboardStarted) return;
  dashboardStarted = true;

  $('login-screen').hidden = true;
  $('app-shell').hidden = false;

  createCharts();
  renderServiceRequests();
  $('nav-service-center').addEventListener('click', event => {
    event.preventDefault();
    showWorkspacePage('service');
  });
  $('nav-mail-service').addEventListener('click', event => {
    event.preventDefault();
    showWorkspacePage('mail');
  });
  $('service-notifications').addEventListener('click', event => {
    const button = event.target.closest('[data-service-action]');
    if (!button) return;
    if (button.dataset.serviceAction === 'accept') acceptServiceRequest(button.dataset.serviceKey);
    if (button.dataset.serviceAction === 'decline') {
      const requests = readServiceRequests();
      const item = requests.find(request => request.key === button.dataset.serviceKey);
      if (item) item.status = 'declined';
      saveServiceRequests(requests);
      renderServiceRequests();
    }
  });
  $('send-service-mail').addEventListener('click', openGmailDraft);
  $('clear-service-mail').addEventListener('click', clearServiceMail);
  $('refresh-btn').addEventListener('click', loadData);
  $('ai-analyze-btn').addEventListener('click', runAIAnalysis);

  $('ai-question').addEventListener('keydown', event => {
    if (event.key === 'Enter') runAIAnalysis();
  });

  loadData();
  setInterval(loadData, REFRESH_MS);
}

async function checkSession() {
  try {
    const response = await fetch('/api/session', { cache: 'no-store' });
    const result = await response.json();
    if (response.ok && result.authenticated) {
      startDashboard();
    } else {
      $('login-screen').hidden = false;
      $('app-shell').hidden = true;
    }
  } catch {
    $('login-screen').hidden = false;
    $('app-shell').hidden = true;
    $('login-error').textContent = 'Unable to verify your session. Please try again.';
    $('login-error').hidden = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  $('login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('login-submit');
    const error = $('login-error');
    button.disabled = true;
    button.textContent = 'SIGNING IN…';
    error.hidden = true;

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: $('login-username').value,
          password: $('login-password').value
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Sign in failed.');
      $('login-form').reset();
      startDashboard();
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    } finally {
      button.disabled = false;
      button.textContent = 'SIGN IN';
    }
  });

  $('logout-btn').addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    window.location.reload();
  });

  checkSession();
});
