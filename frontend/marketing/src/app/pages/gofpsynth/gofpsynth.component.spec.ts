import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { GoFPSynthComponent } from './gofpsynth.component';

describe('GoFPSynth', () => {
  async function setup() {
    return render(GoFPSynthComponent, { providers: [provideRouter([])] });
  }

  it('links to the four instruments and hardware, with on-demand audio', async () => {
    const { container } = await setup();
    screen.getByTestId('gofpsynth-title-watercolor-surface');
    screen.getByTestId('gofpsynth-reaper-watercolor-surface');
    screen.getByTestId('gofpsynth-hardware-watercolor-surface');
    for (const id of ['fuzz-buck', 'gnomerheim', 'formula-drum', 'midi-ranger']) {
      screen.getByTestId(`gofpsynth-${id}-watercolor-surface`);
    }
    for (const id of ['fuzz-buck', 'gnomerheim', 'formula-drum', 'midi-ranger', 'hardware']) {
      expect(container.querySelector('a[href="/gofpsynth#' + id + '"]')).toBeTruthy();
      expect(container.querySelector('#' + id + ' audio[preload="none"]')).toBeTruthy();
    }
    expect(container.querySelectorAll('article img[src$=".webp"]')).toHaveLength(4);
  });

  it('leads with the REAPER mix and pairs the live take with the FM-1', async () => {
    const { container } = await setup();
    const reaper = screen.getByLabelText('Midi Ranger in REAPER full mix');
    expect(container.querySelector('audio')).toBe(reaper);
    expect(reaper.getAttribute('src')).toBe('/media/gofpsynth/midi-ranger-reaper.mp3');
    expect(container.querySelector('a[href="/gofpsynth#midi-ranger-reaper"]')).toBeTruthy();
    expect(container.querySelector('#midi-ranger-reaper a[href$="midi-ranger-reaper.webp"] img')).toBeTruthy();
    const fm1 = screen.getByLabelText('Midi Ranger live on the M-VAVE FM-1');
    expect(fm1.closest('figure')?.querySelector('img[src$="fm-1.webp"]')).toBeTruthy();
    expect(fm1.getAttribute('src')).toBe('/media/gofpsynth/midi-ranger-fm1.mp3');
    expect(container.querySelectorAll('audio[controls][preload="none"]')).toHaveLength(7);
  });

  it('loads GIFs only on request and restores stills on stop or switch', async () => {
    const { container } = await setup();
    const gifs = () => container.querySelectorAll('img[src$=".gif"]');
    expect(gifs()).toHaveLength(0);
    const [first, second] = screen.getAllByRole('button', { name: 'Play GIF' });
    fireEvent.click(first);
    expect(gifs()[0].getAttribute('src')).toContain('fuzz-buck.gif');
    fireEvent.click(second);
    expect(gifs()).toHaveLength(1);
    expect(gifs()[0].getAttribute('src')).toContain('gnomerheim.gif');
    fireEvent.click(screen.getByRole('button', { name: 'Stop GIF' }));
    expect(gifs()).toHaveLength(0);
  });

  it('pauses the previous sound when another demo starts and on exit', async () => {
    const { fixture } = await setup();
    const first = screen.getByLabelText<HTMLAudioElement>('Midi Ranger in REAPER full mix');
    const second = screen.getByLabelText<HTMLAudioElement>('Midi Ranger live on the M-VAVE FM-1');
    first.pause = jest.fn();
    second.pause = jest.fn();
    fireEvent.play(first);
    fireEvent.play(second);
    expect(first.pause).toHaveBeenCalledTimes(1);
    fixture.destroy();
    expect(second.pause).toHaveBeenCalledTimes(1);
  });
});
