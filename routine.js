// ルーティンチェック。{ name, img, done }。done は最後にクリアした日付なので、日付が変われば自然に全部戻る
// shortcut: 画像も localStorage に入れる（1枚およそ100KB、合計5MBまで）。足りなくなったら IndexedDB に移す。
const RKEY = 'jikanwari-routines';
let routines = [], editingR = null, newImg = null;
try { routines = JSON.parse(localStorage.getItem(RKEY)) ?? []; } catch {}

function saveRoutines(next, keepList) {
  try { localStorage.setItem(RKEY, JSON.stringify(next)); } catch {
    alert('保存できませんでした。画像が多すぎるかもしれません。いらないルーティンを消してからやり直してください。');
    return false;
  }
  routines = next;
  renderRoutines(keepList);
  return true;
}
const setDone = (r, done, keepList) => saveRoutines(routines.map(x => x === r ? { ...x, done } : x), keepList);
const clearRoutine = (r, keepList) => setDone(r, new Date().toDateString(), keepList);

let sorting = false;
function moveRoutine(i, d) {
  const next = [...routines];
  [next[i], next[i + d]] = [next[i + d], next[i]];
  if (!saveRoutines(next)) return;
  const row = $('rlist').children[i + d], same = row.querySelector(d < 0 ? '.up' : '.down');
  (same.disabled ? row.querySelector('button:enabled') : same).focus();
}
// 並べ替え中の1行。今日クリアした物も出して、全体の順番を変える
function sortRow(r, i) {
  const li = document.createElement('li'), name = document.createElement('b');
  li.className = 'sort';
  li.append(r.img ? Object.assign(new Image(), { src: r.img, alt: '' }) : document.createElement('i'));
  name.textContent = r.name;
  li.append(name);
  for (const [cls, mark, d, word] of [['up', '↑', -1, '上'], ['down', '↓', 1, '下']]) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, textContent: mark, disabled: !routines[i + d], onclick: () => moveRoutine(i, d) });
    b.setAttribute('aria-label', `${r.name}を${word}へ`);
    li.append(b);
  }
  return li;
}
$('rsort').onclick = () => { sorting = !sorting; renderRoutines(); };

function renderRoutines(keepList) {
  const day = new Date().toDateString();
  const left = routines.filter(r => r.done !== day), done = routines.filter(r => r.done === day);
  if (routines.length < 2) sorting = false;
  if (sorting) $('rlist').replaceChildren(...routines.map(sortRow));
  else if (!keepList) $('rlist').replaceChildren(...left.map(r => {
    const li = document.createElement('li'), card = document.createElement('button'), name = document.createElement('b');
    card.type = 'button';
    card.className = 'card';
    card.routine = r;
    if (r.img) card.append(Object.assign(new Image(), { src: r.img, alt: '', draggable: false }));
    name.textContent = r.name;
    card.append(name);
    card.onpointerdown = e => startSwipe(e, li, card, r);
    li.append(card);
    return li;
  }));
  $('rstatus').textContent = !routines.length ? '毎日続けたい事を、名前と画像で追加してください。'
    : !left.length ? `今日のルーティンを全部クリアしました！ 明日また${routines.length}個もどってきます。`
    : `あと${left.length}個。できたら横にスライドしてクリア。押すと直せます。`;
  if (sorting) $('rstatus').textContent = '↑↓で順番を変えます。終わったら「完了」を押してください。';
  $('rstatus').classList.toggle('all', !sorting && routines.length > 0 && !left.length);
  $('rsort').hidden = routines.length < 2;
  $('rsort').textContent = sorting ? '完了' : '順番を変える';
  $('radd').hidden = sorting;
  recordDay(done.length, routines.length);
  $('rdone').hidden = sorting || !done.length;
  $('rchips').replaceChildren(...done.map(r => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = '✓ ' + r.name;
    b.setAttribute('aria-label', `${r.name}を元に戻す`);
    b.onclick = () => setDone(r, null);
    return b;
  }));
}

function startSwipe(e, li, card, r) {
  if (e.button || !e.isPrimary) return;
  const x0 = e.clientX, t0 = e.timeStamp;
  let dx = 0, moved = false;
  card.setPointerCapture(e.pointerId);
  card.style.transition = 'none';
  card.onclick = () => { if (!moved) openRoutine(r); };
  card.onpointermove = ev => {
    dx = ev.clientX - x0;
    if (Math.abs(dx) > 8) moved = true;
    if (!moved) return;
    card.style.transform = `translateX(${dx}px)`;
    li.className = dx > 0 ? 'right' : 'left';
  };
  const finish = cancelled => {
    card.onpointermove = card.onpointerup = card.onpointercancel = null;
    card.style.transition = '';
    const w = card.offsetWidth, fast = Math.abs(dx) > 60 && Math.abs(dx) / (e.timeStamp - t0 || 1) > .6;
    if (cancelled || !moved || (Math.abs(dx) < w * .35 && !fast)) { card.style.transform = ''; return; }
    card.style.transform = `translateX(${Math.sign(dx) * (w + 20)}px)`;
    li.style.height = li.offsetHeight + 'px';
    li.offsetHeight; // 今の高さを確定させてから縮める
    li.classList.add('gone');
    setTimeout(() => li.remove(), 380);
    clearRoutine(r, true); // 列は描き直さない。続けて次をスライドしても途切れないように
  };
  card.onpointerup = ev => { e = ev; finish(false); };
  card.onpointercancel = () => finish(true);
}
// キーボードの Enter では pointerdown が来ない
$('rlist').addEventListener('click', e => {
  const card = e.target.closest('.card');
  if (card && !card.onclick) openRoutine(card.routine);
});

function showPreview() {
  $('rpreview').hidden = $('rnoimg').hidden = !newImg;
  if (newImg) $('rpreview').src = newImg;
}
function openRoutine(r) {
  editingR = r;
  newImg = r?.img ?? null;
  $('rname').value = r?.name ?? '';
  $('rfile').value = '';
  $('rextra').hidden = !r;
  showPreview();
  $('reditor').showModal();
}
$('radd').onclick = () => openRoutine(null);
$('rcancel').onclick = () => $('reditor').close();
$('rnoimg').onclick = () => { newImg = null; $('rfile').value = ''; showPreview(); };

// 長い辺を800pxまで小さくする
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = Object.assign(new Image(), { src: url });
    await img.decode();
    const k = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; // 透けている画像が黒くならないように
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .8);
  } finally { URL.revokeObjectURL(url); }
}
$('rfile').onchange = async () => {
  const file = $('rfile').files[0], target = editingR;
  if (!file) return;
  $('rsave').disabled = true; // 画像ができる前に保存させない
  try {
    const img = await shrink(file);
    if ($('reditor').open && editingR === target) { newImg = img; showPreview(); }
  } catch { alert('この画像は読みこめませんでした。別の画像を選んでください。'); $('rfile').value = ''; }
  $('rsave').disabled = false;
};
$('redit').onsubmit = e => {
  e.preventDefault();
  const name = $('rname').value.trim();
  if (!name) return $('rname').focus();
  const r = { ...editingR, name, img: newImg };
  if (saveRoutines(editingR ? routines.map(x => x === editingR ? r : x) : [...routines, r])) $('reditor').close();
};
$('rclear').onclick = () => { $('reditor').close(); clearRoutine(editingR); };
$('rdel').onclick = () => {
  if (!confirm(`「${editingR.name}」を消しますか？ 明日からも出なくなります。`)) return;
  $('reditor').close();
  saveRoutines(routines.filter(x => x !== editingR));
};

const TABS = ['routine', 'tasks', 'plan'];
function showTab(id) {
  for (const t of TABS) {
    $(t).hidden = t !== id;
    $('tab-' + t).setAttribute('aria-pressed', t === id);
  }
  try { localStorage.setItem('jikanwari-tab', id); } catch {}
}
for (const t of TABS) $('tab-' + t).onclick = () => showTab(t);
let tab = null;
try { tab = localStorage.getItem('jikanwari-tab'); } catch {}
showTab(TABS.includes(tab) ? tab : 'routine');
renderRoutines();
