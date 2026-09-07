export interface AnalysisChartLegendEntry {
  label: string;
  color: string;
}

interface AnalysisChartPngOptions {
  title: string;
  xAxisLabel: string;
  yAxisLabel: string;
  series?: readonly AnalysisChartLegendEntry[];
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const EXPORT_WIDTH = 1600;
const TEXT_SIZE = 11;
const LINE_HEIGHT = 16;
const PADDING = 12;
const SVG_STYLE_PROPERTIES = [
  'color', 'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity',
  'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing',
  'text-anchor', 'dominant-baseline', 'visibility', 'display',
] as const;

function createStyledPlot(source: SVGSVGElement): SVGSVGElement {
  const clone = source.cloneNode(true) as SVGSVGElement;
  const originals = [source, ...source.querySelectorAll<SVGElement>('*')];
  const copies = [clone, ...clone.querySelectorAll<SVGElement>('*')];

  // A standalone SVG cannot resolve the page's Tailwind classes or CSS variables.
  originals.forEach((element, index) => {
    const copy = copies[index];
    const computed = window.getComputedStyle(element);
    copy.removeAttribute('class');
    copy.removeAttribute('style');
    copy.removeAttribute('vector-effect');
    SVG_STYLE_PROPERTIES.forEach(property => {
      copy.style.setProperty(property, computed.getPropertyValue(property));
    });
  });
  clone.querySelectorAll('[data-analysis-chart-transient]').forEach(element => element.remove());
  return clone;
}

function appendWrappedText(
  svg: SVGSVGElement,
  context: CanvasRenderingContext2D,
  value: string,
  x: number,
  top: number,
  maxWidth: number,
  bold = false,
  textColor = '#334155',
): number {
  context.font = `${bold ? '600' : '400'} ${TEXT_SIZE}px sans-serif`;
  const lines: string[] = [];
  let line = '';
  for (const character of value) {
    if (character === '\n' || (line && context.measureText(line + character).width > maxWidth)) {
      lines.push(line);
      line = '';
    }
    if (character !== '\n') line += character;
  }
  lines.push(line);

  lines.forEach((text, index) => {
    const node = document.createElementNS(SVG_NAMESPACE, 'text');
    node.setAttribute('x', String(x));
    node.setAttribute('y', String(top + TEXT_SIZE + index * LINE_HEIGHT));
    node.setAttribute('fill', textColor);
    node.setAttribute('font-family', 'sans-serif');
    node.setAttribute('font-size', String(TEXT_SIZE));
    node.setAttribute('font-weight', bold ? '600' : '400');
    node.textContent = text;
    svg.appendChild(node);
  });
  return top + lines.length * LINE_HEIGHT;
}

async function renderPng(source: SVGSVGElement, options: AnalysisChartPngOptions): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable.');
  const { width, height } = source.viewBox.baseVal;
  if (width <= 0 || height <= 0) throw new Error('Chart dimensions are invalid.');

  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  // Match the displayed plot so dark-theme axis labels remain legible in the exported image.
  const theme = window.getComputedStyle(source);
  const backgroundColor = theme.getPropertyValue('--pfm-surface').trim() || '#ffffff';
  const textColor = theme.getPropertyValue('--pfm-text').trim() || '#334155';
  const background = document.createElementNS(SVG_NAMESPACE, 'rect');
  background.setAttribute('width', '100%');
  background.setAttribute('height', '100%');
  background.setAttribute('fill', backgroundColor);
  svg.appendChild(background);

  let top = appendWrappedText(svg, context, options.title, PADDING, PADDING, width - PADDING * 2, true, textColor);
  const plot = createStyledPlot(source);
  plot.setAttribute('x', '0');
  plot.setAttribute('y', String(top + 4));
  plot.setAttribute('width', String(width));
  plot.setAttribute('height', String(height));
  svg.appendChild(plot);
  top += height + 12;
  top = appendWrappedText(svg, context, `x: ${options.xAxisLabel}`, PADDING, top, width - PADDING * 2, false, textColor);
  top = appendWrappedText(svg, context, `y: ${options.yAxisLabel}`, PADDING, top, width - PADDING * 2, false, textColor);

  for (const entry of options.series ?? []) {
    const swatch = document.createElementNS(SVG_NAMESPACE, 'rect');
    swatch.setAttribute('x', String(PADDING));
    swatch.setAttribute('y', String(top + 2));
    swatch.setAttribute('width', '9');
    swatch.setAttribute('height', '9');
    swatch.setAttribute('fill', entry.color);
    svg.appendChild(swatch);
    top = appendWrappedText(svg, context, entry.label, PADDING + 15, top, width - PADDING * 2 - 15, false, textColor);
  }

  const totalHeight = top + PADDING;
  canvas.width = EXPORT_WIDTH;
  canvas.height = Math.ceil(totalHeight * EXPORT_WIDTH / width);
  svg.setAttribute('width', String(canvas.width));
  svg.setAttribute('height', String(canvas.height));
  svg.setAttribute('viewBox', `0 0 ${width} ${totalHeight}`);
  const svgBlob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' });
  const imageUrl = URL.createObjectURL(svgBlob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Chart image could not be loaded.'));
      image.src = imageUrl;
    });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Chart PNG could not be encoded.'));
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

/** Snapshots the displayed SVG before awaiting image encoding; no server or VTK capture is involved. */
export async function downloadAnalysisChartPng(source: SVGSVGElement, options: AnalysisChartPngOptions): Promise<void> {
  const png = await renderPng(source, options);
  const url = URL.createObjectURL(png);
  const link = document.createElement('a');
  const fileLabel = options.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').slice(0, 120).trim();
  link.href = url;
  link.download = `analysis-${fileLabel || 'chart'}.png`;
  try {
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    // Allow browsers to start the download before releasing the object URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
