import { Component, input } from '@angular/core';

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
}
