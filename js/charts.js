// Grafici SVG senza dipendenze. Un "gruppo" di pannelli condivide l'asse dei
// tempi e il cursore: muovendo il puntatore su un pannello si aggiornano le
// letture di tutti i pannelli (meteogramma a piccoli multipli, un asse y ciascuno).

import { parseLocal, weekday } from './format.js';

const NS = 'http://www.w3.org/2000/svg';

export function niceTicks(min, max, count = 4) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, ticks: [0, 1] };
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return { min: lo, max: hi, ticks };
}

function el(name, attrs = {}, parent) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

const M = { l: 44, r: 14, t: 10, b: 8 };

/**
 * panels: [{
 *   id, title, unit, height, kind: 'line'|'bar'|'heat',
 *   series: [{ name, values, color, dash?, width? }],
 *   rows (per heat): [{ name, values }],
 *   format(v) -> stringa per la lettura,
 *   zero: boolean (asse y parte da 0), arrows: valori direzione (gradi),
 *   extraReadout(i) -> stringa aggiuntiva
 * }]
 */
export function renderGroup(root, { times, panels, nowIndex = 0, showDays = true, compact = false }) {
  root.innerHTML = '';
  root.classList.add('chart-group');
  const width = Math.max(300, Math.round(root.clientWidth || 640));
  const n = times.length;
  const plotW = width - M.l - M.r;
  const x = (i) => M.l + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const step = plotW / Math.max(1, n - 1);

  // confini di giorno (mezzanotte)
  const dayStarts = [];
  times.forEach((t, i) => { if (parseLocal(t).hh === 0) dayStarts.push(i); });

  const views = [];

  panels.forEach((p, pi) => {
    const wrap = document.createElement('figure');
    wrap.className = 'chart-panel';
    const head = document.createElement('figcaption');
    head.className = 'chart-head';
    head.innerHTML = `<span class="chart-title">${p.title}</span><span class="chart-readout" aria-live="off"></span>`;
    wrap.appendChild(head);

    if (p.series && p.series.length > 1 && !p.noLegend) {
      const lg = document.createElement('div');
      lg.className = 'chart-legend';
      lg.innerHTML = p.series.map((s) => `<span><i style="--c:${s.color}" class="${s.dash ? 'dash' : ''}"></i>${s.name}</span>`).join('');
      wrap.appendChild(lg);
    }

    const isLast = pi === panels.length - 1;
    const h = p.height || (compact ? 110 : 140);
    const axisB = isLast ? 22 : 0;
    const topDays = pi === 0 && showDays ? 16 : 0;
    const H = h + axisB + topDays;
    const svg = el('svg', { viewBox: `0 0 ${width} ${H}`, width: '100%', height: H, class: 'chart-svg', role: 'img', 'aria-label': p.ariaLabel || p.title });
    const y0 = M.t + topDays;
    const yBottom = h + topDays - M.b;
    const y1 = p.arrows ? yBottom - 16 : yBottom; // spazio riservato alle frecce del vento

    // dati e scala y
    let scale, y;
    if (p.kind === 'heat') {
      const rows = p.rows;
      const rh = (y1 - y0) / rows.length;
      rows.forEach((r, ri) => {
        const ry = y0 + ri * rh;
        el('text', { x: M.l - 6, y: ry + rh / 2 + 4, class: 'axis-label', 'text-anchor': 'end' }, svg).textContent = r.name;
        r.values.forEach((v, i) => {
          if (v == null) return;
          el('rect', {
            x: x(i) - step / 2, y: ry + 1, width: Math.max(1, step + 0.5), height: rh - 2,
            class: 'heat-cell', 'fill-opacity': (Math.max(0, Math.min(100, v)) / 100).toFixed(2),
          }, svg);
        });
      });
    } else {
      const all = p.series.flatMap((s) => s.values.filter((v) => v != null));
      let lo = Math.min(...all), hi = Math.max(...all);
      if (p.zero) lo = Math.min(0, lo);
      if (p.minSpan && hi - lo < p.minSpan) { const c = (hi + lo) / 2; lo = c - p.minSpan / 2; hi = c + p.minSpan / 2; if (p.zero) { lo = 0; hi = Math.max(hi, p.minSpan); } }
      if (!all.length) { lo = 0; hi = 1; }
      scale = niceTicks(lo, hi, h > 120 ? 4 : 3);
      y = (v) => y1 - ((v - scale.min) / (scale.max - scale.min)) * (y1 - y0);

      // griglia e tacche
      scale.ticks.forEach((t) => {
        el('line', { x1: M.l, x2: width - M.r, y1: y(t), y2: y(t), class: t === 0 && p.zero ? 'baseline' : 'grid' }, svg);
        el('text', { x: M.l - 6, y: y(t) + 4, class: 'axis-label', 'text-anchor': 'end' }, svg).textContent = p.tick ? p.tick(t) : String(t);
      });
    }

    // confini dei giorni
    dayStarts.forEach((i) => {
      el('line', { x1: x(i), x2: x(i), y1: y0 - topDays + (topDays ? 2 : 0), y2: y1, class: 'day-line' }, svg);
      if (topDays) {
        const next = dayStarts.find((j) => j > i) ?? n - 1;
        if (x(next) - x(i) > 46) {
          el('text', { x: x(i) + 5, y: M.t + 6, class: 'day-label' }, svg).textContent = `${weekday(times[i].slice(0, 10), true)} ${parseLocal(times[i]).d}`;
        }
      }
    });

    // area "passato" più tenue
    if (nowIndex > 0) {
      el('rect', { x: M.l, y: y0, width: x(nowIndex) - M.l, height: y1 - y0, class: 'past-shade' }, svg);
    }

    if (p.kind === 'bar') {
      p.series.forEach((s) => {
        const bw = Math.max(1.5, step * 0.72);
        s.values.forEach((v, i) => {
          if (!v || v <= 0) return;
          const top = y(v), base = y(Math.max(0, scale.min));
          const hgt = Math.max(1, base - top);
          const r = Math.min(2, bw / 2, hgt);
          const x0 = x(i) - bw / 2;
          el('path', {
            d: `M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + bw - r}Q${x0 + bw},${top} ${x0 + bw},${top + r}V${base}Z`,
            style: `fill:${s.color}`, class: 'bar',
          }, svg);
        });
      });
    } else if (p.kind !== 'heat') {
      p.series.forEach((s) => {
        let d = '', pen = false;
        s.values.forEach((v, i) => {
          if (v == null) { pen = false; return; }
          d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
          pen = true;
        });
        el('path', { d, style: `stroke:${s.color}`, class: `line${s.dash ? ' dashed' : ''}`, 'stroke-width': s.width || 2, fill: 'none' }, svg);
        if (s.label) {
          // etichetta diretta alla fine della serie
          let last = s.values.length - 1;
          while (last > 0 && s.values[last] == null) last--;
          s._end = { x: x(last), y: y(s.values[last]) };
        }
      });
      // etichette dirette con anti-collisione verticale
      const labeled = p.series.filter((s) => s.label && s._end);
      if (labeled.length) {
        labeled.sort((a, b) => a._end.y - b._end.y);
        for (let k = 1; k < labeled.length; k++) {
          if (labeled[k]._end.y - labeled[k - 1]._end.y < 12) labeled[k]._end.y = labeled[k - 1]._end.y + 12;
        }
        labeled.forEach((s) => {
          el('text', { x: s._end.x - 4, y: s._end.y - 5, class: 'direct-label', 'text-anchor': 'end' }, svg).textContent = s.label;
        });
      }
    }

    // frecce del vento
    if (p.arrows) {
      const every = Math.max(1, Math.ceil(20 / Math.max(0.1, step)));
      for (let i = 0; i < n; i += every) {
        const deg = p.arrows[i];
        if (deg == null) continue;
        const g = el('g', { transform: `translate(${x(i)},${yBottom - 5}) rotate(${deg + 180})`, class: 'wind-glyph' }, svg);
        el('path', { d: 'M0,-5L3.2,4.5L0,2.4L-3.2,4.5Z' }, g);
      }
    }

    // asse x orario sull'ultimo pannello
    if (isLast) {
      // passo delle etichette in base allo spazio disponibile (>= 34 px)
      const every = [3, 6, 12, 24].find((e) => e * step >= 34) || 24;
      times.forEach((t, i) => {
        const { hh } = parseLocal(t);
        if (hh % every !== 0) return;
        el('text', { x: x(i), y: H - 6, class: 'axis-label', 'text-anchor': 'middle' }, svg).textContent = String(hh).padStart(2, '0');
      });
    }

    // linea "adesso"
    if (nowIndex >= 0 && nowIndex < n) {
      el('line', { x1: x(nowIndex), x2: x(nowIndex), y1: y0, y2: y1, class: 'now-line' }, svg);
    }

    // cursore
    const cursor = el('line', { x1: 0, x2: 0, y1: y0, y2: y1, class: 'cursor', visibility: 'hidden' }, svg);
    const dots = (p.kind === 'line' ? p.series : []).map((s) => el('circle', { r: 4, style: `fill:${s.color}`, class: 'cursor-dot', visibility: 'hidden' }, svg));

    wrap.appendChild(svg);
    root.appendChild(wrap);

    views.push({
      update(i, active) {
        const readout = head.querySelector('.chart-readout');
        readout.textContent = p.readout(i);
        cursor.setAttribute('visibility', active ? 'visible' : 'hidden');
        cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i));
        dots.forEach((dot, k) => {
          const v = p.series[k].values[i];
          if (!active || v == null) { dot.setAttribute('visibility', 'hidden'); return; }
          dot.setAttribute('visibility', 'visible');
          dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(v));
        });
      },
      svg,
    });
  });

  // etichetta dell'ora sotto il cursore
  const stamp = document.createElement('div');
  stamp.className = 'chart-stamp';
  root.prepend(stamp);

  const setIndex = (i, active) => {
    views.forEach((v) => v.update(i, active));
    const t = parseLocal(times[i]);
    stamp.textContent = `${active ? '' : 'Adesso · '}${weekday(times[i].slice(0, 10))} ${t.d}, ore ${String(t.hh).padStart(2, '0')}:00`;
  };

  const toIndex = (svg, clientX) => {
    const r = svg.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * width;
    return Math.max(0, Math.min(n - 1, Math.round(((px - M.l) / plotW) * (n - 1))));
  };

  views.forEach((v) => {
    v.svg.addEventListener('pointermove', (e) => setIndex(toIndex(v.svg, e.clientX), true));
    v.svg.addEventListener('pointerdown', (e) => setIndex(toIndex(v.svg, e.clientX), true));
    v.svg.addEventListener('pointerleave', () => setIndex(nowIndex, false));
  });

  // tastiera: frecce per scorrere le ore
  root.tabIndex = 0;
  root.setAttribute('aria-label', 'Grafici orari: usa le frecce sinistra e destra per scorrere le ore');
  let kb = nowIndex;
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      kb = Math.max(0, Math.min(n - 1, kb + (e.key === 'ArrowRight' ? 1 : -1)));
      setIndex(kb, true);
      e.preventDefault();
    }
  });
  root.addEventListener('blur', () => { kb = nowIndex; setIndex(nowIndex, false); });

  setIndex(Math.max(0, Math.min(n - 1, nowIndex)), false);
}
