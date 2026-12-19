import test from 'node:test';
import assert from 'node:assert/strict';
import { bundledCount, candidates, catalog, legacy, linesFor } from '../src/serifu-catalog.mjs';
import { readTrack } from '../src/serifu-import.mjs';
import { currentLineIndex } from '../src/serifu-clock.mjs';
import { SONG } from '../src/serifu-data.mjs';

const songId = 'dam-4435-18-tv';
const demo = {
  songId, rightsConfirmed: true,
  lines: [
    { t: 0.125, speaker: '案内', text: '青い旗を上げます' },
    { t: 178.75, speaker: '', text: '旗を下ろして一礼' },
  ],
};
const file = data => new Blob([JSON.stringify(data)]);

test('既存1本とDAM候補10件を分離し、出典URLと曲番号を一致させる', () => {
  assert.equal(catalog[0], legacy);
  assert.equal(bundledCount, 1);
  assert.equal(linesFor(legacy.id, new Map()), SONG.lines);
  assert.match(legacy.status, /再配布許諾未確認/);
  assert.equal(new Set(catalog.map(s => s.id)).size, 11);
  assert.deepEqual(candidates.map(s => s.number), [
    '4435-18', '4434-96', '4434-85', '4434-91', '4435-24',
    '4435-19', '4435-34', '4435-23', '4434-88', '4434-84',
  ]);
  for (const song of candidates) {
    assert.equal(song.id, 'dam-' + song.number + '-tv');
    assert.equal(new URL(song.source).searchParams.get('requestNo'), song.number);
    assert.ok(song.artist && song.work && song.title && song.version.includes('TVサイズ'));
    assert.equal(song.status, '曲番号確認・同期未検証');
    assert.equal(linesFor(song.id, new Map()), null);
  }
  assert.match(candidates.at(-1).artist, /シン.*ルヰ/);
});

test('同名の別版・他機種・未登録IDへキューを流用しない', async () => {
  for (const [a, b] of [[0, 6], [3, 7]]) {
    const first = candidates[a], other = candidates[b];
    assert.equal(first.title, other.title);
    assert.notEqual(first.artist, other.artist);
    assert.notEqual(first.version, other.version);
    const local = new Map([[first.id, demo.lines]]);
    assert.equal(linesFor(first.id, local), demo.lines);
    assert.equal(linesFor(other.id, local), null);
    assert.equal(linesFor(legacy.id, local), SONG.lines);
    await assert.rejects(readTrack(file({ ...demo, songId: first.id }), other.id), /曲ID/);
  }
  for (const wrong of ['dam-3704-61-tv', 'joysound-423770', 'unknown']) {
    const data = file({ ...demo, songId: wrong });
    await assert.rejects(readTrack(data, 'dam-4434-84-tv'), /曲ID/);
    await assert.rejects(readTrack(data, wrong), /曲ID/);
  }
});

test('自作例の先頭・終盤それぞれの直前と指定時刻で切り替わる', async () => {
  const lines = await readTrack(file(demo), songId);
  assert.deepEqual(lines, demo.lines);
  for (const [ms, index] of [[124, -1], [125, 0], [178749, 0], [178750, 1]]) {
    assert.equal(currentLineIndex(lines, ms), index);
  }
});

test('利用権未確認、項目の過不足、壊れたJSON、非UTF-8、容量超過を拒否', async () => {
  for (const rightsConfirmed of [undefined, false, 'true', 1]) {
    await assert.rejects(readTrack(file({ ...demo, rightsConfirmed }), songId));
  }
  await assert.rejects(readTrack(file({ ...demo, url: 'invalid' }), songId), /項目/);
  await assert.rejects(readTrack(new Blob(['{']), songId), /JSON/);
  await assert.rejects(readTrack(new Blob([Uint8Array.of(255)]), songId), /UTF-8/);
  await assert.rejects(readTrack(new Blob([new Uint8Array(262145)]), songId), /256 KiB/);
});

test('時刻の逆行・重複、範囲外の時刻や件数、不正な話者・本文を拒否', async () => {
  const [first, last] = demo.lines;
  const bad = [
    [], [null], Array(1001).fill(first), [last, first], [first, first],
    ...[-1, 3601, 0.0001, '10', null].map(t => [{ ...first, t }]),
    ...[{ speaker: 1 }, { speaker: 'a'.repeat(41) }, { text: ' ' },
      { text: 'a'.repeat(161) }, { text: 'a\nb' }, { html: true }].map(patch => [{ ...first, ...patch }]),
  ];
  for (const lines of bad) await assert.rejects(readTrack(file({ ...demo, lines }), songId));
});
