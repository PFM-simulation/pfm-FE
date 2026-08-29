// Minimal dependency-free SVG line chart for phase-fraction-vs-temperature
// curves. Palette + mark specs per the dataviz skill's validated defaults.
const PALETTE_LIGHT = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948'];
const PALETTE_DARK = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'];

function isDark() {
  const root = document.documentElement;
  if (root.getAttribute('data-theme') === 'dark') return true;
  if (root.getAttribute('data-theme') === 'light') return false;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function renderLineChart(container, seriesObj, opts = {}) {
  const dark = isDark();
  const palette = dark ? PALETTE_DARK : PALETTE_LIGHT;
  const ink = dark ? '#ffffff' : '#0b0b0b';
  const secondary = dark ? '#c3c2b7' : '#52514e';
  const muted = '#898781';
  const grid = dark ? '#2c2c2a' : '#e1e0d9';
  const surface = dark ? '#1a1a19' : '#fcfcfb';

  container.innerHTML = '';
  const width = opts.width || container.clientWidth || 640;
  const height = opts.height || 380;
  const margin = { top: 24, right: 16, bottom: 44, left: 52 };
  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;

  const names = Object.keys(seriesObj).sort();
  let xMin = Infinity, xMax = -Infinity, yMin = 0, yMax = 1;
  for (const name of names) {
    for (const [x, y] of seriesObj[name]) {
      if (x < xMin) xMin = x;
      if (x > xMax) xMax = x;
    }
  }
  if (!Number.isFinite(xMin)) { xMin = 0; xMax = 1; }
  yMin = -0.05; yMax = 1.05;

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', '100%');
  svg.style.background = surface;
  svg.style.overflow = 'visible';

  const sx = x => margin.left + ((x - xMin) / (xMax - xMin || 1)) * plotW;
  const sy = y => margin.top + plotH - ((y - yMin) / (yMax - yMin || 1)) * plotH;

  // Gridlines + axes
  const gY = document.createElementNS(svgNS, 'g');
  for (let i = 0; i <= 5; i++) {
    const yv = yMin + (i / 5) * (yMax - yMin);
    const yPix = sy(yv);
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', margin.left); line.setAttribute('x2', width - margin.right);
    line.setAttribute('y1', yPix); line.setAttribute('y2', yPix);
    line.setAttribute('stroke', grid); line.setAttribute('stroke-width', '1');
    gY.appendChild(line);
    const label = document.createElementNS(svgNS, 'text');
    label.setAttribute('x', margin.left - 8); label.setAttribute('y', yPix + 4);
    label.setAttribute('text-anchor', 'end'); label.setAttribute('font-size', '11');
    label.setAttribute('fill', muted);
    label.textContent = yv.toFixed(2);
    gY.appendChild(label);
  }
  svg.appendChild(gY);

  const gX = document.createElementNS(svgNS, 'g');
  for (let i = 0; i <= 5; i++) {
    const xv = xMin + (i / 5) * (xMax - xMin);
    const xPix = sx(xv);
    const label = document.createElementNS(svgNS, 'text');
    label.setAttribute('x', xPix); label.setAttribute('y', height - margin.bottom + 18);
    label.setAttribute('text-anchor', 'middle'); label.setAttribute('font-size', '11');
    label.setAttribute('fill', muted);
    label.textContent = xv.toFixed(0);
    gX.appendChild(label);
  }
  svg.appendChild(gX);

  // Axis titles
  const xTitle = document.createElementNS(svgNS, 'text');
  xTitle.setAttribute('x', margin.left + plotW / 2); xTitle.setAttribute('y', height - 4);
  xTitle.setAttribute('text-anchor', 'middle'); xTitle.setAttribute('font-size', '12');
  xTitle.setAttribute('fill', secondary);
  xTitle.textContent = 'Temperature (K)';
  svg.appendChild(xTitle);

  const yTitle = document.createElementNS(svgNS, 'text');
  yTitle.setAttribute('x', -(margin.top + plotH / 2)); yTitle.setAttribute('y', 14);
  yTitle.setAttribute('text-anchor', 'middle'); yTitle.setAttribute('font-size', '12');
  yTitle.setAttribute('fill', secondary);
  yTitle.setAttribute('transform', 'rotate(-90)');
  yTitle.textContent = 'Phase Fraction';
  svg.appendChild(yTitle);

  // Lines
  names.forEach((name, i) => {
    const color = palette[i % palette.length];
    const pts = seriesObj[name].slice().sort((a, b) => a[0] - b[0]);
    const d = pts.map((p, k) => `${k === 0 ? 'M' : 'L'}${sx(p[0]).toFixed(2)},${sy(p[1]).toFixed(2)}`).join(' ');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', color);
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
    svg.appendChild(path);
  });

  container.appendChild(svg);

  // Legend (always present for >=2 series)
  const legend = document.createElement('div');
  legend.className = 'chart-legend';
  names.forEach((name, i) => {
    const color = palette[i % palette.length];
    const item = document.createElement('span');
    item.className = 'legend-item';
    item.innerHTML = `<span class="legend-swatch" style="background:${color}"></span>${name}`;
    legend.appendChild(item);
  });
  container.appendChild(legend);

  if (opts.title) {
    const t = document.createElement('div');
    t.className = 'chart-title';
    t.textContent = opts.title;
    container.insertBefore(t, container.firstChild);
  }
}
