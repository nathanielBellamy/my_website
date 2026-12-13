import { fireEvent, render, screen } from '@testing-library/angular';
import { provideRouter } from '@angular/router';
import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  it('previews the suite without fetching audio on page load', async () => {
    const { container } = await render(HomeComponent, { providers: [provideRouter([])] });
    screen.getByTestId('hero-heading');
    expect(container.querySelectorAll('article a[href^="/gofpsynth#"]')).toHaveLength(4);
    const audio = container.querySelector('audio')!;
    expect(audio.hasAttribute('src')).toBe(false);
    audio.play = jest.fn().mockResolvedValue(undefined);
    audio.pause = jest.fn();
    fireEvent.click(screen.getByRole('button', { name: 'Play REAPER mix' }));
    expect(audio.src).toContain('/midi-ranger-reaper.mp3');
    screen.getByRole('button', { name: 'Stop REAPER mix' });
    fireEvent.click(screen.getByRole('button', { name: 'Play Fuzz Buck sample' }));
    expect(audio.src).toContain('/fuzz-buck.mp3');
    fireEvent.click(screen.getByRole('button', { name: 'Play Midi Ranger sample' }));
    expect(audio.src).toContain('/midi-ranger.mp3');
    expect(audio.play).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole('button', { name: 'Stop Midi Ranger sample' }));
    expect(audio.pause).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Stop/ })).toBeNull();
  });
});
