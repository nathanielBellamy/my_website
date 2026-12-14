import { Component } from '@angular/core';
import { ArtMotion, useArtMotion } from '../../utils/art-motion';

export interface LogoBar {
  readonly x: number;
  readonly y1: number;
  readonly y2: number;
}

// Exact resting geometry of public/favicon.svg.
export const LOGO_BARS: readonly LogoBar[] = [
  { x: 4, y1: 18, y2: 23 },
  { x: 12, y1: 11, y2: 28 },
  { x: 20, y1: 4, y2: 36 },
  { x: 28, y1: 12, y2: 27 },
  { x: 36, y1: 17, y2: 22 },
];

const MIN_Y = 4;
const MAX_Y = 36;

export function animateLogoBar(bar: LogoBar, index: number, total: number, motion: ArtMotion): [number, number] {
  if (!motion.strength) {
    return [bar.y1, bar.y2];
  }

  const { x, y, dragX, dragY, strength } = motion;
  const restCenter = (bar.y1 + bar.y2) / 2;
  const restHalf = (bar.y2 - bar.y1) / 2;
  const normalizedX = (index / (total - 1)) * 2 - 1;
  const distance = normalizedX - x;
  const peak = Math.exp(-(distance * distance) * 3.2);
  const ripple = Math.sin(index * 1.55 - x * 3.8 + dragX * 3.0) * (4.2 + 2.8 * Math.abs(dragX));

  const targetHalf = Math.max(
    2.5,
    Math.min(16, restHalf * (0.62 + 0.55 * peak) + (7.8 - 2.6 * y) * peak + ripple * 0.45)
  );
  const targetCenter = restCenter + (y * 2.4 + dragY * 3.4) * (0.4 + 0.6 * peak);

  const half = restHalf + strength * (targetHalf - restHalf);
  const center = restCenter + strength * (targetCenter - restCenter);

  const y1 = Math.round(Math.max(MIN_Y, Math.min(MAX_Y - 4, center - half)) * 10) / 10;
  const y2 = Math.round(Math.min(MAX_Y, Math.max(y1 + 4, center + half)) * 10) / 10;
  return [y1, y2];
}

@Component({
  selector: 'app-brand-logo',
  standalone: true,
  templateUrl: './brand-logo.component.html',
  styleUrl: './brand-logo.component.css',
})
export class BrandLogoComponent {
  readonly bars = LOGO_BARS;

  constructor() {
    useArtMotion('a', (svg) => {
      const lines = Array.from(svg.querySelectorAll<SVGLineElement>('line.bar'));
      return (motion) => {
        lines.forEach((line, index) => {
          const [y1, y2] = animateLogoBar(this.bars[index], index, this.bars.length, motion);
          line.setAttribute('y1', String(y1));
          line.setAttribute('y2', String(y2));
        });
      };
    });
  }
}
