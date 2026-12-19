import { bundledCount, candidates, catalog, linesFor } from './serifu-catalog.mjs';
import { readTrack } from './serifu-import.mjs';
import { currentLineIndex } from './serifu-clock.mjs';
import './common.mjs';

const setup = document.getElementById('setup');
const stage = document.getElementById('stage');
const startButton = document.getElementById('go');
const back = document.getElementById('back');
const nowSpeaker = document.getElementById('now-speaker');
const nowText = document.getElementById('now-text');
const nextText = document.getElementById('next-text');
const clock = document.getElementById('clock');
const listEl = document.getElementById('line-list');
const songSelect = document.getElementById('song-select');
const fileInput = document.getElementById('cue-file');
const clearTrack = document.getElementById('clear-track');
const feedback = document.getElementById('feedback');
const localTracks = new Map();

// 話者ごとの色分け（プリズムショーの主要メンバー）。
const SPEAKER_COLORS = {
  'カヅキ': '#ffb020',
  'アレクサンダー': '#ff5a5a',
  'コウジ': '#ff8ac2',
  'シン': '#ffe95a',
  'タイガ': '#6fe08a',
  'カケル': '#6fb7ff',
};
function speakerColor(speaker) {
  for (const name of Object.keys(SPEAKER_COLORS)) {
    if (speaker && speaker.includes(name)) return SPEAKER_COLORS[name];
  }
  return '#b6c0d0';
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

let selectedSong = catalog[0];
let lines = null;
let startedAt = null;   // performance.now() 基準の開始時刻
let offsetMs = 0;       // カラオケ音源とのずれ調整
let rafId = 0;
let lastIndex = -2;
let wakeLock = null;

function renderLineList() {
  listEl.replaceChildren();
  if (!lines) return;
  for (const [index, line] of lines.entries()) {
    const li = document.createElement('li');
    const time = document.createElement('span');
    time.className = 'line-time';
    const fraction = line.t.toFixed(3).slice(-4).replace(/\.?0+$/, '');
    time.textContent = formatTime(line.t) + fraction;
    if (index === 0 || index === lines.length - 1) {
      const marker = document.createElement('small');
      marker.textContent = index === 0 ? '先頭' : '終盤';
      time.append(marker);
    }
    const body = document.createElement('span');
    if (line.speaker) {
      const sp = document.createElement('strong');
      sp.textContent = line.speaker;
      sp.style.color = speakerColor(line.speaker);
      body.append(sp, ' ', line.text);
    } else {
      body.textContent = line.text;
    }
    li.append(time, body);
    listEl.append(li);
  }
}

function selectSong(id) {
  selectedSong = catalog.find(song => song.id === id);
  const { title, artist, work, version, number, status, source } = selectedSong;
  songSelect.value = id;
  document.getElementById('song-title').textContent = title;
  document.getElementById('song-version').textContent = number ? 'DAM ' + number + ' · ' + version : version;
  document.getElementById('artist').textContent = artist;
  document.getElementById('work').textContent = work;
  document.getElementById('status').textContent = status;
  document.getElementById('source').textContent = number ? '出典　LIVE DAM AiR 公式特集（アニメ映像）' : '出典　' + source;
  document.getElementById('example').textContent = JSON.stringify({
    songId: id, rightsConfirmed: false,
    lines: [
      { t: 0.5, speaker: '案内', text: '青い旗を上げます' },
      { t: 8, speaker: '案内', text: '旗を下ろして一礼' },
    ],
  }, null, 2);

  lines = linesFor(id, localTracks);
  const local = localTracks.has(id);
  const availability = document.getElementById('availability');
  availability.textContent = lines
    ? (local ? '端末から読込済み' : '同梱キュー') + ' · ' + lines.length + '件'
    : '同期表示に未対応（キュー未収録）';
  startButton.disabled = !lines;
  startButton.textContent = lines ? '表示画面へ' : 'キューを読み込むと表示できます';
  document.getElementById('instructions').hidden = !lines;
  document.getElementById('list-heading').hidden = !lines;
  document.getElementById('local-track').open = !lines || local;
  clearTrack.hidden = !local;
  feedback.textContent = '';
  renderLineList();
}

document.getElementById('counts').textContent =
  '同梱 ' + bundledCount + '本　DAM候補 ' + candidates.length + '件　実機同期実測 0件';
for (const song of catalog) {
  const label = song.number ? song.number + '　' + song.title + ' / ' + song.version : '同梱　' + song.title;
  songSelect.add(new Option(label, song.id));
}
songSelect.addEventListener('change', () => selectSong(songSelect.value));
selectSong(selectedSong.id);

fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (!file) return;
  fileInput.value = '';
  const id = selectedSong.id;
  // 読込中に別の版へ切り替わったり、古いキューで開始したりしないようにする。
  fileInput.disabled = songSelect.disabled = clearTrack.disabled = startButton.disabled = true;
  feedback.textContent = '確認中…';
  try {
    const imported = await readTrack(file, id);
    localTracks.set(id, imported);
    selectSong(id);
    feedback.textContent = '読み込みました。練習用一覧で時刻を確認してください。';
  } catch (error) {
    feedback.textContent = error.message + ' キューは変更していません。';
  } finally {
    fileInput.disabled = songSelect.disabled = clearTrack.disabled = false;
    startButton.disabled = !lines;
  }
});

clearTrack.addEventListener('click', () => {
  localTracks.delete(selectedSong.id);
  selectSong(selectedSong.id);
});

function render(elapsedMs) {
  const idx = currentLineIndex(lines, elapsedMs);
  clock.textContent = formatTime(elapsedMs / 1000);
  if (idx === lastIndex) return;
  lastIndex = idx;
  const current = lines[idx];
  const next = lines[idx + 1];
  if (current) {
    nowSpeaker.textContent = current.speaker || ' ';
    nowSpeaker.style.color = speakerColor(current.speaker);
    nowText.textContent = current.text;
  } else {
    nowSpeaker.textContent = ' ';
    nowText.textContent = 'まもなく…';
  }
  nextText.textContent = next ? `つぎ: ${next.speaker ? `${next.speaker} ` : ''}${next.text}` : '';
}

function tick(now) {
  if (startedAt === null) return;
  render(Math.max(0, now - startedAt + offsetMs));
  rafId = requestAnimationFrame(tick);
}

function sync() {
  cancelAnimationFrame(rafId);
  startedAt = performance.now();
  offsetMs = 0;
  lastIndex = -2;
  stage.classList.add('running');
  tick(startedAt);
}

async function keepScreenAwake() {
  try {
    if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
  } catch (_) { /* 未対応の場合はそのまま使用 */ }
}

function enter() {
  if (!lines) return;
  setup.hidden = true;
  stage.hidden = false;
  stage.classList.remove('running');
  startedAt = null;
  lastIndex = -2;
  nowSpeaker.textContent = ' ';
  nowText.textContent = 'カラオケが始まったら画面をタップ';
  nextText.textContent = '';
  clock.textContent = '0:00';
  keepScreenAwake();
}

function exit() {
  cancelAnimationFrame(rafId);
  rafId = 0;
  startedAt = null;
  stage.hidden = true;
  setup.hidden = false;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
}

// ずれ調整ボタン（音源ごとに冒頭の長さが違うため）。
for (const button of document.querySelectorAll('[data-offset]')) {
  button.addEventListener('pointerdown', event => event.stopPropagation());
  button.addEventListener('click', event => {
    event.stopPropagation();
    offsetMs += Number(button.dataset.offset);
    if (startedAt !== null) lastIndex = -2;
  });
}

startButton.addEventListener('click', enter);
back.addEventListener('pointerdown', event => event.stopPropagation());
back.addEventListener('click', event => { event.stopPropagation(); exit(); });
stage.addEventListener('pointerdown', event => {
  if (event.isPrimary && !event.target.closest('button')) sync();
});
stage.addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('keydown', event => {
  if (stage.hidden) return;
  if (event.key === 'Escape') exit();
  if (event.key === ' ') { event.preventDefault(); sync(); }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !stage.hidden && startedAt !== null) {
    cancelAnimationFrame(rafId);
    tick(performance.now());
    if (!wakeLock) keepScreenAwake();
  }
});
