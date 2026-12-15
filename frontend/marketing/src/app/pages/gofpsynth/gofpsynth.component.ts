import { Component, OnDestroy, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WatercolorTextComponent } from '../../components/watercolor-text/watercolor-text.component';
import { instruments, mediaPath } from './instruments';

@Component({
  selector: 'app-gofpsynth',
  imports: [RouterLink, WatercolorTextComponent],
  templateUrl: './gofpsynth.component.html',
  styleUrl: './gofpsynth.component.css',
})
export class GoFPSynthComponent implements OnDestroy {
  readonly instruments = instruments;
  readonly mediaPath = mediaPath;
  readonly repository = 'https://github.com/nathanielBellamy/GoFPSynth_Releases';
  readonly animation = signal('');
  private activeAudio?: HTMLAudioElement;

  toggleAnimation(id: string) {
    this.animation.update(current => current === id ? '' : id);
  }

  playSample(audio: HTMLAudioElement) {
    if (this.activeAudio !== audio) this.activeAudio?.pause();
    this.activeAudio = audio;
  }

  ngOnDestroy() {
    this.activeAudio?.pause();
  }
}
