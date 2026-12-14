import { Component } from '@angular/core';
import { ArtMotion, useArtMotion } from '../../utils/art-motion';

type Point = [number, number];

// Keep the original cubic ribbon at rest. Expand the two smooth joins so we
// can subdivide each span independently when the pointer gets close.
function ribbon(t: number): Point[] {
  const arc = Math.sin(t * Math.PI);
  return [
    [0, 240],
    [110, 240], [115, 260 - t * 58], [168, 248 - t * 33],
    [238, 234 - t * 40], [251 + t * 76, 92 + t * 305], [323 + t * 56, 92 + t * 305],
    [420 + t * 66, 92 + t * 305], [414 + t * 40, 365 - t * 308 - arc * 80], [504 + t * 48, 365 - t * 308],
    [594 + t * 56, 365 - t * 308 + arc * 80], [630 - t * 20, 152 + t * 155], [696 + t * 48, 152 + t * 155],
    [762 + t * 116, 152 + t * 155], [810, 258], [920, 213],
  ];
}

function midpoint(a: Point, b: Point): Point {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

// De Casteljau subdivision gives the mouse local control without flattening
// the curves or introducing corners. Cache these points on first interaction.
function subdivide(points: Point[]): Point[] {
  const result = [points[0]];
  function split(a: Point, b: Point, c: Point, d: Point, depth: number) {
    if (!depth) {
      result.push(b, c, d);
      return;
    }
    const ab = midpoint(a, b), bc = midpoint(b, c), cd = midpoint(c, d);
    const left = midpoint(ab, bc), right = midpoint(bc, cd);
    const center = midpoint(left, right);
    split(a, ab, left, center, depth - 1);
    split(center, right, cd, d, depth - 1);
  }
  for (let i = 0; i < points.length - 1; i += 3) {
    split(points[i], points[i + 1], points[i + 2], points[i + 3], 3);
  }
  return result;
}

function bend(points: Point[], strand: number, motion: ArtMotion) {
  const { x, y, dragX, dragY, strength } = motion;
  const cx = 450 * (1 + x), cy = 235 * (1 + y);
  const sweep = 42 * dragY + 25 * dragX;
  let path = 'M0 240C';
  for (let i = 1; i < points.length; i++) {
    const [px, py] = points[i];
    const dx = px - cx, dy = py - cy;
    // Part the strands around the cursor and send a wider wake through them.
    const push = 1.65 * Math.exp(-(dx * dx + dy * dy) / 6800);
    const envelope = Math.exp(-dx * dx / 64000);
    const phase = dx / 74 + strand * 3 - y * 2;
    const sway = (13 + sweep) * Math.sin(phase) - 16 * y;
    const u = px + strength * (dx * push + envelope * 31 * dragX);
    const v = py + strength * (dy * push + envelope * sway);
    path += Math.round(u * 10) / 10 + ' ' + Math.round(v * 10) / 10 + ' ';
  }
  return path;
}

@Component({
  selector: 'app-wave',
  template: `
    <svg viewBox="0 0 900 470" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="spectrum">
          <stop stop-color="#61ffce" stop-opacity="0"/>
          <stop offset=".22" stop-color="#53f8be"/>
          <stop offset=".46" stop-color="#5effe8"/>
          <stop offset=".69" stop-color="#51acff"/>
          <stop offset="1" stop-color="#aa83ff"/>
        </linearGradient>
        <pattern id="dots" width="23" height="23" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".9" fill="#88dafa" opacity=".35"/>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#dots)"/>
      <path d="M93 240H910M323 20V450M691 20V450" stroke="#93c8d8" stroke-dasharray="3 7" opacity=".25"/>
      <path d="M316 47h14m-7-7v14m-7 361h14m-7-7v14M684 47h14m-7-7v14m-7 361h14m-7-7v14" stroke="#8fb2be" opacity=".65"/>
      <g fill="none" stroke="url(#spectrum)">
        @for (line of lines; track $index) {
          <path [attr.d]="line" stroke-width="1.05" />
        }
      </g>
    </svg>
  `,
  styles: `
    :host {
      background: radial-gradient(ellipse at 43% 50%, #15e6ae14, transparent 55%),
                  radial-gradient(ellipse at 78% 45%, #306be417, transparent 52%);
      mask-image: linear-gradient(90deg, transparent, black 20%);
    }
    svg { width: 100%; height: 100%; mask-image: linear-gradient(transparent, black 18% 82%, transparent); }
    g { opacity: .84; }
    @media (max-width: 740px) {
      path { stroke-width: 1.55; }
    }
    @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
      :host(.playing) g { transform-origin: center; animation: pulse-wave 1.6s ease-in-out infinite alternate; }
    }
    @keyframes pulse-wave {
      0% { transform: scaleY(.84); }
      100% { transform: scaleY(1.1); opacity: 1; }
    }
  `,
})
export class WaveComponent {
  private readonly curves = Array.from({ length: 57 }, (_, i) => ribbon(i / 56));
  readonly lines = this.curves.map(([start, ...points]) => `M${start}C${points.join(' ')}`);

  constructor() {
    useArtMotion(
      'section',
      svg => {
        const paths = svg.querySelectorAll('g path');
        const points = this.curves.map(subdivide);
        return motion => paths.forEach((path, i) => {
          path.setAttribute('d', motion.strength ? bend(points[i], i / 56, motion) : this.lines[i]);
        });
      },
      {
        withinHostBounds: true,
        excludeSelector: 'app-watercolor-name',
      }
    );
  }
}
