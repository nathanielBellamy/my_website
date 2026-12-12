import { Component } from '@angular/core';

// Interpolate the control points of two curves to form a twisting ribbon.
function ribbon(t: number) {
  const arc = Math.sin(t * Math.PI);
  return `M0 240
    C110 240 115 ${260 - t * 58} 168 ${248 - t * 33}
    C238 ${234 - t * 40} ${251 + t * 76} ${92 + t * 305} ${323 + t * 56} ${92 + t * 305}
    C${420 + t * 66} ${92 + t * 305} ${414 + t * 40} ${365 - t * 308 - arc * 80} ${504 + t * 48} ${365 - t * 308}
    S${630 - t * 20} ${152 + t * 155} ${696 + t * 48} ${152 + t * 155}
    S810 258 920 213`;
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
    :host(.playing) g { transform-origin: center; animation: pulse-wave 1.6s ease-in-out infinite alternate; }
    @keyframes pulse-wave {
      0% { transform: scaleY(.84); }
      100% { transform: scaleY(1.1); opacity: 1; }
    }
  `,
})
export class WaveComponent {
  readonly lines = Array.from({ length: 57 }, (_, i) => ribbon(i / 56));
}
