import { SONG } from './serifu-data.mjs';

const prettyRhythm = 'KING OF PRISM by PrettyRhythm';
const prideTheHero = 'KING OF PRISM -PRIDE the HERO-';

// DAM公式特集の作品別リストと各曲リンクの requestNo。字幕と実機の再生時間は未確認。
export const damSource = 'https://www.clubdam.com/feature/excite/feature_0582.html';

function dam(work, number, title, artist, version = '') {
  return Object.freeze({
    id: 'dam-' + number + '-tv',
    work, number, title, artist,
    version: version ? version + ' / TVサイズ' : 'TVサイズ',
    source: 'https://www.clubdam.com/karaokesearch/songleaf.html?requestNo=' + number,
    status: '曲番号確認・同期未検証',
  });
}

export const candidates = Object.freeze([
  dam(prettyRhythm, '4435-18', 'EZ DO DANCE', '仁科カヅキ VS 大和アレクサンダー', 'K.O.P.REMIX'),
  dam(prettyRhythm, '4434-96', 'ドラマチックLOVE', '一条シン、太刀花ユキノジョウ、香賀美タイガ、十王院カケル、鷹梁ミナト、西園寺レオ ほか'),
  dam(prettyRhythm, '4434-85', 'Over the Sunshine!', '一条シン with Over The Rainbow', 'Shin with Over The Rainbow ver.'),
  dam(prettyRhythm, '4434-91', 'pride', '如月ルヰ', '如月ルヰ ver.'),
  dam(prideTheHero, '4435-24', 'Reboot', '速水ヒロ', 'Hiro ver.'),
  dam(prideTheHero, '4435-19', 'FREEDOM', '仁科カヅキ', 'THUNDER STORM ver.'),
  dam(prideTheHero, '4435-34', 'EZ DO DANCE', '大和アレクサンダー VS 香賀美タイガ', 'THUNDER STORM ver.'),
  dam(prideTheHero, '4435-23', 'pride', '速水ヒロ', 'KING OF PRISM ver.'),
  dam(prideTheHero, '4434-88', 'Vivi℃ Heart Session!', 'エーデルローズ新入生'),
  dam(prideTheHero, '4434-84', 'CRAZY GONNA CRAZY', '一条シン & 如月ルヰ'),
]);

// 既存データだけを従来のIDで参照する。DAM版への関連付けは行わない。
export const legacy = Object.freeze({
  id: SONG.id, title: SONG.title, work: SONG.work,
  version: '劇場版本編基準', artist: '仁科カヅキ VS 大和アレクサンダー',
  source: 'KING OF PRISM Wiki（wiki3.jp/kinpri）',
  status: '既存同梱・再配布許諾未確認・同期未検証',
});

export const catalog = Object.freeze([legacy, ...candidates]);

const bundled = new Map([[legacy.id, SONG.lines]]);
export const bundledCount = bundled.size;

export function linesFor(songId, localTracks) {
  return localTracks.get(songId) ?? bundled.get(songId) ?? null;
}
