import { catalog } from './serifu-catalog.mjs';

const maxBytes = 256 * 1024;

function checkFields(value, keys, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) {
    throw new TypeError(label + 'の項目は ' + keys.join('、') + ' を指定してください。');
  }
}

function validText(value, limit) {
  return typeof value === 'string' && value.length <= limit &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value);
}

export async function readTrack(file, songId) {
  if (file.size > maxBytes) throw new RangeError('256 KiB 以下のファイルを選んでください。');
  let track;
  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    track = JSON.parse(json);
  } catch {
    throw new TypeError('UTF-8 の JSON ファイルを読み込めませんでした。');
  }
  checkFields(track, ['songId', 'rightsConfirmed', 'lines'], 'ファイル');
  if (!catalog.some(song => song.id === songId) || track.songId !== songId) {
    throw new TypeError('曲IDが一致しません。選択した曲の番号とバージョンを確認してください。');
  }
  if (track.rightsConfirmed !== true) {
    throw new TypeError('利用権を確認した素材だけ rightsConfirmed を true にしてください。');
  }
  if (!Array.isArray(track.lines) || track.lines.length < 1 || track.lines.length > 1000) {
    throw new RangeError('キューは1〜1000件で指定してください。');
  }
  let previous = -1;
  for (const [index, line] of track.lines.entries()) {
    const label = (index + 1) + '件目';
    checkFields(line, ['t', 'speaker', 'text'], label);
    if (!Number.isFinite(line.t) || line.t < 0 || line.t > 3600 ||
        line.t <= previous || Number(line.t.toFixed(3)) !== line.t) {
      throw new RangeError(label + 'の時刻は0〜3600秒（小数第3位まで）で、前の時刻より後にしてください。');
    }
    if (!validText(line.speaker, 40) || !validText(line.text, 160) || !line.text.trim()) {
      throw new TypeError(label + 'は話者40文字以内、本文1〜160文字で改行せずに指定してください。');
    }
    previous = line.t;
  }
  return track.lines;
}
