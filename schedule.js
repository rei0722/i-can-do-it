// 時刻はすべて「0:00からの分」。shortcut: 日付をまたぐ予定は扱わない。必要になったら日付を持たせる。
const DEFAULT_MIN = 30;

const T = '(午前|午後)?\\s*(\\d{1,2})(?::(\\d{2})|時(?!間)(?:(半)|(\\d{1,2})分)?)';
const RANGE = new RegExp(`${T}\\s*(?:-|~|〜|–|から)\\s*${T}(?:まで)?`);
const SINGLE = new RegExp(`${T}\\s*(まで|から|に|~|〜|-)?`);

function toTime([ampm, h, m, half, m2]) {
  let hour = +h;
  const minute = half ? 30 : +(m || m2 || 0);
  if (ampm === '午後' && hour < 12) hour += 12;
  if (ampm === '午前' && hour === 12) hour = 0;
  return hour < 24 && minute < 60 ? hour * 60 + minute : null;
}

// 「14:00 歯医者 1時間」→ { name, min, at, by }。書いていないものは null（プランを考えるときに決める）
function parseLine(line) {
  let s = line.normalize('NFKC').replace(/^\s*[・\-*•]\s*/, '').trim();
  if (!s) return null;
  let at = null, min = null, by = null, m;
  if ((m = s.match(RANGE))) {
    const a = toTime(m.slice(1, 6)), b = toTime(m.slice(6, 11));
    if (a !== null && b !== null && b > a) { at = a; min = b - a; s = s.replace(m[0], ' '); }
  }
  if (at === null && (m = s.match(SINGLE))) {
    if (m[6] === 'まで') by = toTime(m.slice(1, 6));
    else if ((at = toTime(m.slice(1, 6))) !== null) s = s.replace(m[0], ' ');
  }
  // 「18時30分まで」の30分を、かかる時間と読まない
  if (min === null && (m = s.match(/(\d+(?:\.\d+)?)\s*(?:時間|h(?![a-z]))\s*(?:(半)|(\d+)\s*分)?|(?<![\d時])(\d+)\s*(?:分|min)/i))) {
    const v = m[4] ? +m[4] : Math.round(m[1] * 60) + (m[2] ? 30 : +(m[3] || 0));
    if (v > 0 && v <= 1440) { min = v; s = s.replace(m[0], ' '); }
  }
  s = s.replace(/\s+/g, ' ').trim();
  return { name: s.replace(/を?(したい|やりたい|(頑張|がんば)りたい|する|やる)(です)?$/, '') || s || '予定', min, at, by };
}

const MEALS = [
  { name: '朝ごはん', re: /朝(食|ご飯|ごはん)/, at: 420, min: 30 },
  { name: '昼ごはん', re: /昼(食|ご飯|ごはん)|ランチ/, at: 720, min: 45 },
  { name: '夜ごはん', re: /夕(食|飯|ご飯|ごはん)|[夜晩](ご飯|ごはん)|晩飯/, at: 1140, min: 45 },
];
// 上から順に最初に当てはまったものを使う。from は置きたい時刻（0 はできるだけ早く）
const KINDS = [
  { re: /勉強|英語|英単語|数学|国語|理科|社会|宿題|課題|テスト|受験|レポート|論文|仕事|作業|制作|開発|編集|執筆|企画|資料|プログラ|練習/, from: 0, min: 60, why: '集中がいる事を先に' },
  { re: /メール|連絡|電話|返信|予約|申し込み|振り込み/, from: 1, min: 15, why: '短く終わる用事を早めに' },
  { re: /掃除|そうじ|洗濯|片付け|片づけ|料理|皿洗い|家事/, from: 780, min: 30, why: '昼食のあとは体を動かす' },
  { re: /買い物|買いもの|銀行|郵便|病院|歯医者|歯科|美容院|散髪|役所|図書館/, from: 840, min: 45, why: '外の用事は午後にまとめて' },
  { re: /運動|筋トレ|ジム|ランニング|ジョギング|走る|散歩|ウォーキング|ヨガ|スポーツ/, from: 1020, min: 45, why: '夕方に体を動かして切りかえる' },
  { re: /ゲーム|映画|動画|アニメ|ドラマ|YouTube|漫画|マンガ|趣味|遊/i, from: 1200, min: 60, why: 'やる事のあとの楽しみに' },
  { re: /読書|本を読|日記|ストレッチ|瞑想/, from: 1230, min: 30, why: '静かな夜に落ち着いて' },
  { re: /風呂|シャワー/, from: 1260, min: 30, why: '寝る前にさっぱりと' },
];
const OTHER = { from: 1, min: DEFAULT_MIN, why: '空いている時間に' };
const WHEN = [[/朝|午前/, 0], [/昼|午後/, 765], [/夕方/, 1020], [/夜|寝る前/, 1200]];

// a〜b の空いている一番早い所。なければ null
function slot(list, min, a, b) {
  for (const o of [...list].sort((x, y) => x.at - y.at)) {
    if (a < o.at + o.min && a + min > o.at) a = o.at + o.min;
  }
  return a + min <= b ? a : null;
}

// やる事から from〜to の1日を組み立てる。入らないものは left で返す
function planDay(tasks, from, to) {
  const items = [], left = [];
  const put = (name, min, at, why) => items.push({ name, min, at, why });
  const flexible = [], meals = [];

  for (const t of tasks) {
    const meal = MEALS.find(m => m.re.test(t.name));
    const kind = KINDS.find(k => k.re.test(t.name)) ?? OTHER;
    const min = t.min ?? (meal ?? kind).min;
    if (t.at !== null) put(t.name, Math.min(min, 1440 - t.at), t.at, '決まった時刻');
    else if (meal) meals.push({ task: t, name: t.name, min, at: meal.at });
    else {
      const when = WHEN.find(([re]) => re.test(t.name));
      flexible.push({ task: t, name: t.name, min, by: t.by, at: when ? when[1] : kind.from, why: when ? '書いてある時間帯に' : kind.why });
    }
  }
  for (const m of MEALS) {
    if (from <= m.at + 60 && !tasks.some(t => m.re.test(t.name))) meals.push(m);
  }
  for (const m of meals) {
    const at = slot(items, m.min, Math.max(m.at, from), to);
    if (at !== null) put(m.name, m.min, at, 'しっかり食べて力をつける');
    else if (m.task) left.push(m.task);
  }
  if (to - from >= 120 && !tasks.some(t => /振り返り|ふりかえり/.test(t.name)) && slot(items, 15, to - 15, to) !== null) {
    put('振り返りと明日の準備', 15, to - 15, '明日も続けるために');
  }

  // 締め切りがあるものを先に、次に早い時間に置きたいものから
  flexible.sort((a, b) => (a.by ?? 1440) - (b.by ?? 1440) || a.at - b.at);
  for (const t of flexible) {
    const end = Math.min(t.by ?? to, to);
    const wanted = t.by === null ? Math.max(t.at, from) : from;
    const best = slot(items, t.min, wanted, end);
    const at = best ?? slot(items, t.min, from, end);
    if (at === null) left.push(t.task);
    else put(t.name, t.min, at, t.by !== null ? `${Math.floor(t.by / 60)}:${String(t.by % 60).padStart(2, '0')}に間に合うように` : best === null ? OTHER.why : t.why);
  }
  return { items, left };
}

// 重なる予定を横に並べるための列。5分の予定も文字が読めるよう、10分ぶんの場所をとる
function columns(items) {
  const rows = [];
  let group = [], ends = [];
  for (const item of [...items].sort((a, b) => a.at - b.at || b.min - a.min)) {
    if (ends.every(e => e <= item.at)) { group = []; ends = []; }
    let col = ends.findIndex(e => e <= item.at);
    if (col < 0) col = ends.length;
    ends[col] = item.at + Math.max(item.min, 10);
    const row = { item, col };
    group.push(row);
    rows.push(row);
    for (const r of group) r.cols = ends.length;
  }
  return rows;
}

if (typeof module !== 'undefined') module.exports = { parseLine, planDay, columns };
