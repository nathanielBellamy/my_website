import { Component, input } from '@angular/core';
import { ArtMotion, useArtMotion } from '../../utils/art-motion';
import { artParts } from './art-parts';

@Component({
  selector: 'app-cover-art',
  templateUrl: './cover-art.component.html',
  styleUrl: './cover-art.component.css',
})
export class CoverArtComponent {
  readonly scene = input.required<boolean>();
  readonly variant = input.required<number>();
  readonly lines = Array.from({ length: 36 }, (_, i) => i);

  constructor() {
    useArtMotion('a', svg => this.scene() ? landscape(svg, this.variant()) : pattern(svg, this.variant()));
  }
}

function landscape(svg: SVGSVGElement, variant: number) {
  const [stars] = artParts(svg, '.stars');
  const sparks = artParts(svg, '.spark');
  const [orb] = artParts(svg, '.orb');
  const ridges = artParts(svg, '.ridge');

  return ({ x, y, dragX, strength: s }: ArtMotion) => {
    stars(s ? `translate(${x * s * 11} ${y * s * 4})` : '');
    sparks.forEach((spark, i) => {
      const glint = Math.cos(4 * x + 2 * y + i * Math.PI);
      spark(s ? `translate(${x * s * 17} ${y * s * 6}) rotate(${s * (45 + 90 * x)}) scale(${1 + s * (.4 + .65 * glint)})` : '');
    });

    const tilt = variant === 1 ? `rotate(${s * (20 * x + 10 * dragX)} 164 82)`
               : variant === 3 ? `rotate(${s * 28 * x} 155 68)` : '';
    orb(s ? `translate(${s * (44 * x - 9 * dragX)} ${s * (20 * y - 13)}) ${tilt}` : '');

    ridges.forEach((ridge, i) => {
      // Extend each silhouette past the edges before panning it. The nearest
      // hills travel furthest, opposite the motion of the sky.
      const depth = (i + 1) / ridges.length;
      const margin = 34 * depth * s;
      const pan = Math.max(-1, Math.min(1, x - dragX * depth * .55));
      const rise = s * depth * (6 + 6 * y);
      ridge(s ? `translate(${-margin * (1 + pan)} ${-rise}) scale(${1 + margin / 240} ${1 + rise / 180})` : '');
    });
  };
}

function pattern(svg: SVGSVGElement, variant: number) {
  const lines = artParts(svg, ':scope > *');
  return ({ x, y, dragX, dragY, strength: s }: ArtMotion) => {
    lines.forEach((line, i) => {
      if (!s) return line('');
      const t = i / (lines.length - 1);
      const phase = t * Math.PI * 2;
      const ripple = Math.sin(phase - 3 * x + 2 * y);
      const twist = s * (20 + 50 * x + 24 * dragX);
      switch (variant) {
        case 0: // Fan the orbits apart.
          line(`rotate(${twist * t}) translate(${s * (9 + 14 * y) * ripple} 0) scale(1 ${1 + s * y * .26})`);
          break;
        case 1: // Pull the center of the square spiral towards the pointer.
          line(`translate(${s * t * 38 * x} ${s * t * 38 * y}) rotate(${twist * t * 2.5})`);
          break;
        case 2: // Comb through a stack of waves.
          line(`translate(${s * (18 * ripple + 14 * x)} ${s * (14 * y + 8 * ripple)}) rotate(${s * (12 * x + 8 * ripple)})`);
          break;
        case 3: // Open and close the petals.
          line(`rotate(${twist}) translate(${s * (10 + 14 * y) * Math.cos(phase)} ${s * (10 + 14 * y) * Math.sin(phase)}) rotate(${s * 12 * ripple})`);
          break;
        default: // Flex the spine of the helix.
          line(`translate(${s * (14 * ripple + 12 * x)} ${s * (10 * y - 8 * dragY)}) rotate(${twist * (t - .5) + s * 18 * ripple})`);
      }
    });
  };
}
