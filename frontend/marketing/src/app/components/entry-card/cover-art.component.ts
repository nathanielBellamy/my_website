import { Component, input } from '@angular/core';

@Component({
  selector: 'app-cover-art',
  templateUrl: './cover-art.component.html',
  styleUrl: './cover-art.component.css',
})
export class CoverArtComponent {
  readonly scene = input.required<boolean>();
  readonly variant = input.required<number>();
  readonly lines = Array.from({ length: 36 }, (_, i) => i);
}
