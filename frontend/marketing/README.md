# Marketing

## GoFPSynth

The home page and `/gofpsynth` read the same catalog in
`src/app/pages/gofpsynth/instruments.ts`. Keep instrument IDs stable. They
form shareable links such as `/gofpsynth#formula-drum` and select the files
in `public/media/gofpsynth/`. Media is checked in, so building the website
doesn't require a GoFPSynth checkout or a running CMS.

For each instrument, use the release screenshot at full size as
`<id>.webp` and a smaller 840px-wide copy as `<id>-preview.webp`. The
originals are in `GoFPSynth_Releases/screenshots/` (Ice theme for Midi
Ranger). The GIFs and hardware photos come from
`GoFPSynth/presentation/gifs/linkedin/`. Only the Play GIF button requests
the animated file. Avoid placing assets directly under `public/gofpsynth/`
because the Go server would treat the route as a directory.

To regenerate the audio, run these commands in GoFPSynth after building the
host renderer, using an empty output folder for the WAVs.

```sh
mkdir -p build/web-samples
build/host/fb_render build/web-samples/fuzz-buck.wav
build/host/fb_render --synth gnomerheim build/web-samples/gnomerheim.wav --bpm 100
build/host/fb_render --synth formula-drum build/web-samples/formula-drum.wav --kit MONZA_GP
build/host/fb_render build/web-samples/midi-ranger.wav --patch HYPER_PLUCK --ranger --notes 60 --hold 8
cp fpga/build/fpga_workstation_master.wav build/web-samples/workstation.wav
for file in build/web-samples/*.wav; do
  ffmpeg -i "$file" -af "loudnorm=I=-18:TP=-2:LRA=9" -ar 44100 -codec:a libmp3lame -b:a 160k "${file%.wav}.mp3"
done
```

The workstation render comes from `make -C fpga test-workstation`. Copy the
resulting MP3 files into `public/media/gofpsynth/` after checking playback.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Karma](https://karma-runner.github.io) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
