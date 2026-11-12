// Small inline-SVG charts (no library). Bars only: magnitude over time or categories.
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)'];
let chartSeq = 0;
// Vertical gradient per series: full color at the top, softer at the base.
const colorOf = (series, i) => series[i]?.color || SERIES[i % 5];
const gradients = (id, series) => `<defs>${series.map((_, i) => `<linearGradient id="${id}-${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${colorOf(series, i)};stop-opacity:1"/><stop offset="1" style="stop-color:${colorOf(series, i)};stop-opacity:.55"/></linearGradient>`).join('')}</defs>`;

// Top of the axis = 4 equal, round steps (1, 2, 5 x 10^n; whole numbers below 10).
function niceMax(v) {
  if (!(v > 0)) return 4;
  const raw = v / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p;
  let step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 && p >= 10 ? 2.5 : n <= 5 ? 5 : 10) * p;
  if (step < 1) step = 1;
  return step * 4;
}
function topRounded(x, y, w, h, r) {
  if (h <= 0) return '';
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

// data: [{ label, tip?, <seriesKey>: number }]; series: [{ key, label }]
export function barChart(data, { series = [{ key: 'value', label: '' }], format = v => String(v), height = 200, stacked = true, labelEvery = 0, labelFormat = l => l } = {}) {
  if (!data.length) return '<div class="empty">No data in this period.</div>';
  const W = 640, H = height, padL = 44, padR = 8, padT = 10, padB = 24;
  const totals = data.map(d => stacked ? series.reduce((s, x) => s + (Number(d[x.key]) || 0), 0) : Math.max(...series.map(x => Number(d[x.key]) || 0)));
  const max = niceMax(Math.max(...totals));
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const slot = plotW / data.length;
  const groupW = Math.max(2, Math.min(42, slot * 0.72));
  const y = v => padT + plotH - (v / max) * plotH;
  const every = labelEvery || Math.max(1, Math.ceil(data.length / 12));
  const gid = `g${++chartSeq}`, fill = i => `url(#${gid}-${i})`;
  let svg = gradients(gid, series);
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, yy = y(v);
    svg += `<line class="${i ? 'gridline' : 'baseline'}" x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}"/>`;
    svg += `<text class="axis" x="${padL - 6}" y="${yy + 3}" text-anchor="end">${esc(format(v, true))}</text>`;
  }
  data.forEach((d, i) => {
    const x0 = padL + slot * i + (slot - groupW) / 2;
    const tipLines = series.filter(s => s.label || series.length === 1).map(s => `${s.label ? esc(s.label) + ': ' : ''}${esc(format(Number(d[s.key]) || 0))}`);
    const tip = `<b>${esc(d.tip || labelFormat(d.label))}</b>${tipLines.join('<br>')}`;
    if (stacked) {
      let base = 0;
      series.forEach((s, si) => {
        const v = Number(d[s.key]) || 0; if (!v) return;
        const top = y(base + v), bottom = y(base);
        const gap = base > 0 ? 2 : 0;
        const isTop = series.slice(si + 1).every(n => !(Number(d[n.key]) > 0));
        const h = Math.max(0, bottom - top - gap);
        svg += isTop ? `<path d="${topRounded(x0, top, groupW, h, 4)}" fill="${fill(si)}"/>` : `<rect x="${x0}" y="${top}" width="${groupW}" height="${h}" fill="${fill(si)}"/>`;
        base += v;
      });
    } else {
      const bw = (groupW - 2 * (series.length - 1)) / series.length;
      series.forEach((s, si) => { const v = Number(d[s.key]) || 0; svg += `<path d="${topRounded(x0 + si * (bw + 2), y(v), bw, y(0) - y(v), 4)}" fill="${fill(si)}"/>`; });
    }
    svg += `<rect class="hit" x="${padL + slot * i}" y="${padT}" width="${slot}" height="${plotH}" fill="transparent" data-tip="${esc(tip)}"/>`;
    if (i % every === 0) svg += `<text class="axis xl" x="${padL + slot * i + slot / 2}" y="${H - 7}" text-anchor="middle">${esc(labelFormat(d.label))}</text>`;
  });
  const legend = series.length > 1 ? `<div class="legend">${series.map((s, i) => `<span><i style="background:${colorOf(series, i)}"></i>${esc(s.label)}</span>`).join('')}</div>` : '';
  return `${legend}<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart">${svg}</svg></div>`;
}

// Lines over time. data: [{ label, tip?, <seriesKey>: number|null }]; null leaves a gap.
// The first series gets a soft area fill; every point has a hover target.
export function lineChart(data, { series = [{ key: 'value', label: '' }], format = v => String(v), height = 200, labelFormat = l => l, min0 = true, maxCap = null } = {}) {
  if (!data.length || !data.some(d => series.some(s => Number.isFinite(d[s.key])))) return '<div class="empty">No data in this period.</div>';
  const W = 640, H = height, padL = 44, padR = 12, padT = 12, padB = 24;
  const vals = data.flatMap(d => series.map(s => d[s.key])).filter(Number.isFinite);
  let max = niceMax(Math.max(...vals)); if (maxCap != null) max = Math.min(max, maxCap) || maxCap;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const x = i => padL + (data.length === 1 ? plotW / 2 : (plotW * i) / (data.length - 1));
  const y = v => padT + plotH - (Math.max(0, v) / max) * plotH;
  const gid = `l${++chartSeq}`;
  const every = Math.max(1, Math.ceil(data.length / 12));
  let svg = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${colorOf(series, 0)};stop-opacity:.32"/><stop offset="1" style="stop-color:${colorOf(series, 0)};stop-opacity:0"/></linearGradient></defs>`;
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, yy = y(v);
    svg += `<line class="${i ? 'gridline' : 'baseline'}" x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}"/><text class="axis" x="${padL - 6}" y="${yy + 3}" text-anchor="end">${esc(format(v, true))}</text>`;
  }
  // Smooth path through the points (Catmull-Rom as cubic Bezier), split at gaps.
  const runs = key => { const out = []; let cur = []; data.forEach((d, i) => { if (Number.isFinite(d[key])) cur.push([x(i), y(d[key])]); else if (cur.length) { out.push(cur); cur = []; } }); if (cur.length) out.push(cur); return out; };
  const curve = pts => pts.map((p, i) => { if (!i) return `M${p[0]},${p[1]}`; const p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p3 = pts[i + 1] || p; const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6], c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6]; return `C${c1[0]},${Math.min(padT + plotH, c1[1])} ${c2[0]},${Math.min(padT + plotH, c2[1])} ${p[0]},${p[1]}`; }).join('');
  series.forEach((s, si) => {
    for (const pts of runs(s.key)) {
      if (si === 0 && pts.length > 1) svg += `<path d="${curve(pts)}L${pts[pts.length - 1][0]},${padT + plotH}L${pts[0][0]},${padT + plotH}Z" fill="url(#${gid})"/>`;
      svg += `<path d="${curve(pts)}" fill="none" stroke="${colorOf(series, si)}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      for (const [px, py] of pts) svg += `<circle cx="${px}" cy="${py}" r="3.2" fill="var(--card)" stroke="${colorOf(series, si)}" stroke-width="2"/>`;
    }
  });
  const slot = plotW / Math.max(1, data.length - 1);
  data.forEach((d, i) => {
    const lines = series.filter(s => s.label || series.length === 1).map(s => `${s.label ? esc(s.label) + ': ' : ''}${Number.isFinite(d[s.key]) ? esc(format(d[s.key])) : '—'}`);
    svg += `<rect class="hit" x="${Math.max(padL, x(i) - slot / 2)}" y="${padT}" width="${data.length === 1 ? plotW : slot}" height="${plotH}" fill="transparent" data-tip="${esc(`<b>${esc(d.tip || labelFormat(d.label))}</b>${lines.join('<br>')}`)}"/>`;
    if (i % every === 0 || i === data.length - 1) svg += `<text class="axis xl" x="${x(i)}" y="${H - 7}" text-anchor="${i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}">${esc(labelFormat(d.label))}</text>`;
  });
  const legend = series.length > 1 ? `<div class="legend">${series.map((s, i) => `<span><i style="background:${colorOf(series, i)}"></i>${esc(s.label)}</span>`).join('')}</div>` : '';
  return `${legend}<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">${svg}</svg></div>`;
}

// Horizontal bars inside a table cell.
export const barCell = (value, max, text) => `<div class="bar-cell"><div class="track"><div class="fill" style="width:${max > 0 ? Math.max(1, (value / max) * 100) : 0}%"></div></div><span>${esc(text)}</span></div>`;

export function attachTooltips(root, tooltip) {
  root.addEventListener('mousemove', e => {
    const t = e.target.closest?.('[data-tip]');
    if (!t) { tooltip.hidden = true; return; }
    tooltip.innerHTML = t.getAttribute('data-tip');
    tooltip.hidden = false;
    const r = tooltip.getBoundingClientRect();
    let x = e.clientX + 14, y = e.clientY + 14;
    if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
    tooltip.style.left = x + 'px'; tooltip.style.top = y + 'px';
  });
  root.addEventListener('mouseleave', () => { tooltip.hidden = true; });
}
