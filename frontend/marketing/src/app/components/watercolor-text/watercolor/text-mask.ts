export interface RasterizedTextMask {
  readonly canvas: HTMLCanvasElement;
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
}

// Rasterizes the exact DOM glyph positions of the heading text onto an offscreen canvas
// so the GPU fluid display pass matches the HTML heading pixel-for-pixel across fonts,
// kerning, letter-spacing, and wrapping.
export function rasterizeTextMask(
  textEl: HTMLElement,
  dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
): RasterizedTextMask | null {
  const hostRect = textEl.getBoundingClientRect();
  const cssWidth = hostRect.width;
  const cssHeight = hostRect.height;
  if (cssWidth <= 0 || cssHeight <= 0) {
    return null;
  }

  const clampedDpr = Math.min(Math.max(dpr, 1), 2.5);
  const pixelWidth = Math.max(1, Math.round(cssWidth * clampedDpr));
  const pixelHeight = Math.max(1, Math.round(cssHeight * clampedDpr));

  const canvas = document.createElement('canvas');
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  const style = window.getComputedStyle(textEl);
  ctx.scale(pixelWidth / cssWidth, pixelHeight / cssHeight);
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';

  const sampleMetrics = ctx.measureText('Hyg');
  const hasFontBox =
    typeof sampleMetrics.fontBoundingBoxAscent === 'number' &&
    typeof sampleMetrics.fontBoundingBoxDescent === 'number' &&
    sampleMetrics.fontBoundingBoxAscent + sampleMetrics.fontBoundingBoxDescent > 0;

  const fontAscent = hasFontBox ? sampleMetrics.fontBoundingBoxAscent : 0;
  const fontBoxHeight = hasFontBox
    ? sampleMetrics.fontBoundingBoxAscent + sampleMetrics.fontBoundingBoxDescent
    : 0;

  ctx.textBaseline = hasFontBox ? 'alphabetic' : 'middle';

  let drewViaRanges = false;
  if (typeof document.createRange === 'function') {
    const range = document.createRange();
    if (typeof range.getClientRects === 'function') {
      const walker = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();

      while (node) {
        const value = node.textContent ?? '';
        for (let i = 0; i < value.length; ) {
          const codePoint = value.codePointAt(i);
          const charLen = typeof codePoint === 'number' && codePoint > 0xffff ? 2 : 1;
          const ch = value.slice(i, i + charLen);
          if (!ch.trim()) {
            i += charLen;
            continue;
          }
          range.setStart(node, i);
          range.setEnd(node, i + charLen);
          const charRect = range.getClientRects()[0];
          if (!charRect || charRect.width <= 0 || charRect.height <= 0) {
            i += charLen;
            continue;
          }

          const x = charRect.left - hostRect.left;
          const top = charRect.top - hostRect.top;
          const y = hasFontBox
            ? top + (charRect.height - fontBoxHeight) / 2 + fontAscent
            : top + charRect.height / 2;

          ctx.fillText(ch, x, y);
          drewViaRanges = true;
          i += charLen;
        }
        node = walker.nextNode();
      }
    }
  }

  if (!drewViaRanges) {
    const fallbackText = (textEl.textContent ?? '').trim();
    if (!fallbackText) {
      return null;
    }
    if ('letterSpacing' in ctx && style.letterSpacing) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = style.letterSpacing;
    }
    const y = hasFontBox
      ? (cssHeight - fontBoxHeight) / 2 + fontAscent
      : cssHeight / 2;
    ctx.fillText(fallbackText, 0, y);
  }

  return { canvas, cssWidth, cssHeight, pixelWidth, pixelHeight };
}
