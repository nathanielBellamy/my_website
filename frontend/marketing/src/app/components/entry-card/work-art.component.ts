import { Component, input } from '@angular/core';
import { ArtMotion, useArtMotion } from '../../utils/art-motion';
import { artParts } from './art-parts';

@Component({
  selector: 'app-work-art',
  templateUrl: './work-art.component.html',
  styles: `
    :host {
      display: grid;
      place-items: center;
      width: 100%;
      height: 100%;
      color: var(--ink);
      background:
        radial-gradient(circle, #ffffff30 .7px, transparent 1px) center / 16px 16px,
        radial-gradient(ellipse at center, var(--shade), var(--color-card) 84%);
      mask-image: linear-gradient(to right, transparent, black 24%);
    }
    svg { position: absolute; width: 100%; height: 100%; max-height: 270px; }
    .solid { fill: var(--shade); }
    .top { fill: currentColor; fill-opacity: .42; }
    .side { fill: currentColor; fill-opacity: .18; }
    @media (max-width: 680px) {
      :host { mask-image: linear-gradient(black 80%, transparent); }
    }
  `,
})
export class WorkArtComponent {
  readonly variant = input.required<number>();
  readonly bars = [30, 54, 90, 62, 116, 84, 48, 70, 36];

  // The guide wires run between corresponding corners of the plates.
  wires(slide: number, lift: number) {
    const wire = `l${-2 * slide} ${74 + 2 * lift}`;
    return `M${-88 + slide} ${-31 - lift}${wire}M${88 + slide} ${-31 - lift}${wire}M${slide} ${13 - lift}${wire}`;
  }

  barFace(height: number) { return `M-9 0H9v${height}l-9 5-9-5Z`; }
  barSide(height: number) { return `M-9 0 0 5v${height}l-9-5Z`; }

  constructor() {
    useArtMotion('a', svg => {
      const parts = artParts(svg, '.piece');
      const guides = svg.querySelector('.guides');
      const variant = this.variant();
      if (variant === 3) return this.levels(svg, parts);

      return ({ x, y, dragX, strength: s }) => {
        const slide = s * (24 * x + 8 * dragX);
        const lift = s * (12 - 10 * y);
        guides?.setAttribute('d', this.wires(slide, lift));

        parts.forEach((part, i) => {
          if (!s) return part('');
          const t = i / (parts.length - 1);
          switch (variant) {
            case 0: {
              const depth = i - 1;
              part(`translate(${slide * depth} ${-lift * depth})`);
              break;
            }
            case 1: {
              // Separate each half of the cube along its isometric axes.
              const layer = i < 4 ? -1 : 1;
              const side = [0, -1, 1, 0][i % 4];
              const depth = [-1, 0, 0, 1][i % 4];
              const spread = s * (16 + 10 * x);
              part(`translate(${side * spread + layer * slide * .6} ${depth * spread / 2 - layer * lift * .65})`);
              break;
            }
            case 2: {
              // Bend the coil, keeping its center cap on the last winding.
              const depth = Math.min(i, parts.length - 2) / (parts.length - 2);
              const bend = Math.sin(depth * Math.PI) * slide;
              part(`translate(${bend} ${(1 - 2 * depth) * lift}) rotate(${slide * .55})`);
              break;
            }
            default: {
              const ripple = Math.cos(t * 5 - x * 3 + dragX);
              part(`translate(${(2 * t - 1) * lift} ${s * (15 * ripple + 7 * y)}) rotate(${slide * .45 * ripple})`);
            }
          }
        });
      };
    });
  }

  private levels(svg: SVGSVGElement, parts: ReturnType<typeof artParts>) {
    const faces = svg.querySelectorAll('.piece .solid');
    const sides = svg.querySelectorAll('.piece .side');
    return ({ x, y, dragY, strength }: ArtMotion) => {
      const cursor = Math.max(-1, Math.min(1, x * 2));
      parts.forEach((part, i) => {
        const distance = 2 * i / (parts.length - 1) - 1 - cursor;
        const peak = Math.exp(-distance * distance * 8);
        const height = 24 + (80 - 26 * y) * peak + 10 * Math.sin(i * 2 + x * 5 + dragY);
        const delta = strength * (this.bars[i] - height);
        // Keep the beveled caps and bases intact as the bars rise.
        faces[i].setAttribute('d', this.barFace(this.bars[i] - delta));
        sides[i].setAttribute('d', this.barSide(this.bars[i] - delta));
        part(strength ? `translate(0 ${delta})` : '');
      });
    };
  }
}
