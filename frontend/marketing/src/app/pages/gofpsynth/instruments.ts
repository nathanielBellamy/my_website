export const mediaPath = '/media/gofpsynth/';

export const instruments = [
  {
    id: 'fuzz-buck',
    name: 'Fuzz Buck',
    type: 'Supersaw synthesizer',
    description: 'Seven sawtooth oscillators give each voice its buzz. Turn up the wavefolder and fuzz for a rougher edge, or let the left and right voices drift apart for a wide stereo pad.',
    details: 'Layer patches across 16 parts, lock a sound to a single key, or route a chord through the built-in Midi Ranger arpeggiator.',
    demo: 'Binaural Pad, Buzz Buck and Supersaw Lead',
    alt: 'Fuzz Buck editor with a red stag, stereo scope and fuzz controls',
  },
  {
    id: 'gnomerheim',
    name: 'Gnomerheim',
    type: 'Analog-style polysynth',
    description: 'Two oscillators feed an Oberheim-inspired filter. Sweep from low-pass through a notch to high-pass in one motion, then add chorus to spread the sound across the stereo field.',
    details: 'Hard sync and cross-modulation bring out sharper tones. For softer chords, dial in small differences in tuning and timing between voices.',
    demo: 'Four-bar arrangement at 100 BPM',
    alt: 'Gnomerheim editor with an amber oscilloscope and four mixer strips',
  },
  {
    id: 'formula-drum',
    name: 'Formula Drum',
    type: 'Drum machine',
    description: 'Every hit starts with synthesis. Layer up to four voices on a track, pairing a deep kick with a metallic click or a resonant drum body with a burst of noise.',
    details: 'Nine sound engines cover 16 internal tracks. Another 16 drive external MIDI gear. Set parameters per step, add ratchets and chain patterns live.',
    demo: 'Monza GP kit, pattern 1 at 132 BPM',
    alt: 'Formula Drum editor with drum pads, layered voices and a step sequencer',
  },
  {
    id: 'midi-ranger',
    name: 'Midi Ranger',
    type: 'MIDI arpeggiator',
    description: 'Hold a key and Midi Ranger builds a chord, voices it across parts and turns it into a rhythm. Each part can follow its own pattern, range and swing.',
    details: 'Record patterns and crossfade between two scenes. Midi Ranger sends notes to other instruments, so the sound you hear here comes from Fuzz Buck.',
    demo: 'One held note driving Fuzz Buck’s Hyper Pluck',
    alt: 'Midi Ranger editor with chord settings, part controls and a note grid',
  },
];
