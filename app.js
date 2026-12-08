const REFRESH_MS = 20000;
let temperatureChart, vibrationChart;
const $ = (id) => document.getElementById(id);

function formatNumber(value, digits = 2) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(digits) : '—';
}
function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'medium' });
}
function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2800);
}
function chartOptions() {
  return {
    responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false }, tooltip: { backgroundColor: '#1b2b40', titleColor: '#eaf4ff', bodyColor: '#c6d3e4', borderColor: '#334963', borderWidth: 1 } },
    scales: {
      x: { ticks: { color: '#71849d', maxTicksLimit: 6, font: { size: 9 } }, grid: { color: '#223149' } },
      y: { ticks: { color: '#71849d', font: { size: 9 } }, grid: { color: '#223149' } }
    }
  };
}
function createCharts() {
  const common = chartOptions();
  temperatureChart = new Chart($('temperature-chart'), { type: 'line', data: { labels: [], datasets: [{ data: [], borderColor: '#42d6e8', backgroundColor: 'rgba(66,214,232,.10)', fill: true, tension: .35, pointRadius: 2, pointHoverRadius: 5, borderWidth: 2 }] }, options: common });
  vibrationChart = new Chart($('vibration-chart'), { type: 'line', data: { labels: [], datasets: [{ data: [], borderColor: '#a78bfa', backgroundColor: 'rgba(167,139,250,.10)', fill: true, tension: .35, pointRadius: 2, pointHoverRadius: 5, borderWidth: 2 }] }, options: common });
}
function updateChart(chart, labels, values) {
  chart.data.labels = labels;
  chart.data.datasets[0].data = values;
  chart.update();
}
function setDeviceStatus(latestDate) {
  const ageMs = latestDate ? Date.now() - new Date(latestDate).getTime() : Infinity;
  // This indicates data freshness, not a direct ESP32 network connection test.
  const fresh = ageMs >= 0 && ageMs <= 120000;
  $('side-status').textContent = fresh ? 'Receiving recent data' : 'No recent data';
  $('last-updated').textContent = latestDate ? formatTime(latestDate) : 'No readings received';
  const dot = document.querySelector('.device-mini .pulse-dot');
  dot.style.background = fresh ? 'var(--green)' : 'var(--amber)';
  dot.style.boxShadow = fresh ? '0 0 10px #5ee0a080' : '0 0 10px #f5bd6380';
}
function renderReadings(feeds) {
  const body = $('readings-body');
  $('reading-count').textContent = `${feeds.length} records`;
  if (!feeds.length) {
    body.innerHTML = '<tr><td colspan="5" class="empty-cell">No readings found in this channel.</td></tr>';
    return;
  }
  body.innerHTML = feeds.slice().reverse().slice(0, 10).map(feed => `
    <tr>
      <td>${formatTime(feed.created_at)}</td>
      <td>${formatNumber(feed.field1)} V</td>
      <td>${formatNumber(feed.field2, 3)} A</td>
      <td>${formatNumber(feed.field3)} W</td>
      <td>${formatNumber(feed.field4, 3)} kWh</td>
    </tr>`).join('');
}
async function loadData() {
  $('refresh-btn').textContent = '…';
  try {
    const response = await fetch('/api/data', { cache: 'no-store' });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Could not load ThingSpeak data');
    const feeds = (payload.feeds || []).filter(feed => feed.created_at);
    if (!feeds.length) throw new Error('The ThingSpeak channel has no readings yet.');
    const latest = feeds[feeds.length - 1];
    $('temperature-value').textContent = formatNumber(latest.field1);
    $('vibration-value').textContent = formatNumber(latest.field2, 3);
    $('current-value').textContent = formatNumber(latest.field3, 3);
    $('rpm-value').textContent = formatNumber(latest.field4, 0);
    const labels = feeds.map(feed => new Date(feed.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    updateChart(temperatureChart, labels, feeds.map(feed => Number(feed.field1)));
    updateChart(vibrationChart, labels, feeds.map(feed => Number(feed.field2)));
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

async function runAIAnalysis() {
  const button = $('ai-analyze-btn');
  const result = $('ai-result');
  const question = $('ai-question').value.trim();
  button.disabled = true;
  button.textContent = 'Analysing…';
  result.innerHTML = '<div class="ai-placeholder">Reviewing recent readings…</div>';
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question })
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'AI analysis failed');
    // Render plain text safely; do not interpret model output as HTML.
    const content = document.createElement('div');
    content.className = 'ai-response-text';
    content.textContent = payload.analysis || 'The AI returned no analysis.';
    result.replaceChildren(content);
    const meta = document.createElement('div');
    meta.className = 'ai-meta';
    meta.textContent = `Based on ${payload.readingsUsed || 0} recent ThingSpeak readings. AI output may be inaccurate.`;
    result.appendChild(meta);
  } catch (error) {
    result.innerHTML = '';
    const message = document.createElement('div');
    message.className = 'ai-error';
    message.textContent = error.message;
    result.appendChild(message);
  } finally {
    button.disabled = false;
    button.textContent = '✦ Analyse with AI';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  createCharts();
  $('refresh-btn').addEventListener('click', loadData);
  $('ai-analyze-btn').addEventListener('click', runAIAnalysis);
  loadData();
  setInterval(loadData, REFRESH_MS);
});
