// 毎日の達成度。log は { '2026-12-22': [クリアした数, 全部の数] }。ルーティンを消しても過去の記録は残る
const LKEY = 'jikanwari-log';
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// 今日までの n 日分。rate は 0〜100。記録を始める前は null、始めたあとに開かなかった日は 0
function lastDays(log, today, n) {
  const first = Object.keys(log).sort()[0];
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (n - 1 - i));
    const key = dayKey(date), [done, total] = log[key] ?? [0, 0];
    return { date, done, total, rate: !first || key < first ? null : total ? Math.round(done / total * 100) : 0 };
  });
}

if (typeof module !== 'undefined') module.exports = { lastDays, dayKey };
else {
  let log = {}, span = 7;
  try { log = JSON.parse(localStorage.getItem(LKEY)) ?? {}; } catch {}

  window.recordDay = (done, total) => {
    const key = dayKey(new Date());
    if (total) log[key] = [done, total]; else delete log[key];
    try { localStorage.setItem(LKEY, JSON.stringify(log)); } catch {}
    drawChart();
  };

  function drawChart() {
    const days = lastDays(log, new Date(), span), known = days.filter(d => d.rate !== null);
    $('chart').hidden = !known.length;
    if (!known.length) return;
    const md = d => `${d.date.getMonth() + 1}/${d.date.getDate()}`;
    const wd = d => d.date.toLocaleDateString('ja-JP', { weekday: 'short' });
    const text = d => `${md(d)}（${wd(d)}） ` + (d.rate === null ? '記録なし' : d.total ? `${d.rate}%（${d.total}個中${d.done}個）` : '0%（開いていない日）');
    $('caverage').textContent = Math.round(known.reduce((s, d) => s + d.rate, 0) / known.length) + '%';
    $('cperfect').textContent = known.filter(d => d.rate === 100).length + '日';
    for (const n of [7, 30]) $('c' + n).setAttribute('aria-pressed', n === span);
    const pick = bar => {
      $('bars').querySelector('.on')?.classList.remove('on');
      bar.classList.add('on');
      $('cread').textContent = bar.getAttribute('aria-label');
    };
    $('bars').replaceChildren(...days.map((d, i) => {
      const bar = document.createElement('button'), fill = document.createElement('i'), label = document.createElement('span');
      bar.type = 'button';
      bar.setAttribute('aria-label', text(d));
      fill.style.height = (d.rate ?? 0) + '%';
      const back = days.length - 1 - i;
      if (span === 7) label.textContent = back ? wd(d) : '今日';
      else if (back % 7 === 0) label.textContent = back ? md(d) : '今日';
      bar.append(fill, label);
      bar.onclick = bar.onpointerenter = bar.onfocus = () => pick(bar);
      return bar;
    }));
    pick($('bars').lastChild);
  }
  for (const n of [7, 30]) $('c' + n).onclick = () => { span = n; drawChart(); };
}
