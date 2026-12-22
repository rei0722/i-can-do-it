// ToDoリスト。{ text, done }。ルーティンと違い、日付が変わっても消えず、戻りもしない
const TKEY = 'jikanwari-todos';
let todos = [];
try { todos = JSON.parse(localStorage.getItem(TKEY)) ?? []; } catch {}

function saveTodos(next) {
  try { localStorage.setItem(TKEY, JSON.stringify(next)); } catch {
    alert('保存できませんでした。ルーティンの画像を減らしてから、やり直してください。');
    renderTodos();
    return false;
  }
  todos = next;
  renderTodos();
  return true;
}

function renderTodos() {
  const left = todos.filter(t => !t.done), done = todos.filter(t => t.done);
  $('tlist').replaceChildren(...[...left, ...done].map(t => {
    const li = document.createElement('li'), label = document.createElement('label'), box = document.createElement('input'), text = document.createElement('span'), del = document.createElement('button');
    box.type = 'checkbox';
    box.checked = t.done;
    box.onchange = () => saveTodos(todos.map(x => x === t ? { ...x, done: box.checked } : x));
    text.textContent = t.text;
    label.append(box, text);
    del.type = 'button';
    del.textContent = '×';
    del.setAttribute('aria-label', `${t.text}を消す`);
    del.onclick = () => saveTodos(todos.filter(x => x !== t));
    li.append(label, del);
    return li;
  }));
  $('tstatus').textContent = !todos.length ? 'やる事を書いて追加してください。終わるまで残ります。'
    : left.length ? `残り${left.length}件` : '全部終わりました！';
  $('tclear').hidden = !done.length;
}

$('tform').onsubmit = e => {
  e.preventDefault();
  const text = $('tnew').value.trim();
  if (text && saveTodos([...todos, { text, done: false }])) $('tnew').value = '';
  $('tnew').focus();
};
$('tclear').onclick = () => saveTodos(todos.filter(t => !t.done));
renderTodos();
