import { Component, OnDestroy, signal, ViewChild, ElementRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { instruments, mediaPath } from '../gofpsynth/instruments';
import { WatercolorTextComponent } from '../../components/watercolor-text/watercolor-text.component';
import { WaveComponent } from './wave.component';

@Component({
  selector: 'app-home',
  imports: [RouterLink, WaveComponent, WatercolorTextComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent implements OnDestroy {
  readonly instruments = instruments;
  readonly mediaPath = mediaPath;
  readonly playing = signal('');
  readonly failed = signal('');
  @ViewChild('preview') private preview!: ElementRef<HTMLAudioElement>;

  async toggleSample(id: string) {
    const audio = this.preview.nativeElement;
    if (this.playing() === id) {
      audio.pause();
      this.playing.set('');
      return;
    }
    this.failed.set('');
    this.playing.set(id);
    audio.src = mediaPath + id + '.mp3';
    try {
      await audio.play();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.failed.set(id);
      this.playing.set('');
    }
  }

  ngOnDestroy() {
    if (this.playing()) this.preview.nativeElement.pause();
  }
}
