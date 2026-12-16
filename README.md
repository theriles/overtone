<div align="center">

# Overtone

**Let's invent music from scratch.**

An interactive explainer that starts with a vibrating string and, one scroll at a time,<br>
rebuilds notes, octaves, the twelve-note keyboard and the scales of the world.

### [▶ Open the explainer](https://theriles.github.io/overtone/) &nbsp;·&nbsp; turn your sound on

[![Deploy](https://github.com/theriles/overtone/actions/workflows/pages.yml/badge.svg)](https://github.com/theriles/overtone/actions/workflows/pages.yml)
![Svelte 5](https://img.shields.io/badge/Svelte-5-ff3e00?logo=svelte&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Web Audio](https://img.shields.io/badge/Web%20Audio-no%20libraries-a8763e)
[![License: MIT](https://img.shields.io/badge/license-MIT-232220)](LICENSE)

<img src="docs/circle.gif" alt="Twelve stacked fifths wrap around the octave and miss the starting note by 3 Hz" width="720">

</div>

## Why

Most music theory starts with names: C major, semitones, the circle of fifths. Overtone starts with physics and never uses a word before the visual has earned it. By the end, the twelve keys of a piano are no longer a convention you memorise but the answer to a problem you watched appear.

Every step is something you can see **and hear**: the waves are synthesised live and the piano is a real recorded grand.

## The story

| | |
|---|---|
| <img src="docs/wave.png" width="420" alt="A sound is a wave"> | **1. A sound is a wave.** Drag the frequency up from 1 Hz. While you can still count the humps, it's a wobble; push it high enough and it turns into a note. |
| <img src="docs/harmonics.png" width="420" alt="Nature doesn't produce single notes"> | **2. Nature doesn't produce single notes.** A plucked string vibrates at 220 Hz *and* 440, 660, 880… Add the pieces one by one until your reconstruction sounds like the real string. |
| <img src="docs/fifths.png" width="420" alt="Stacking fifths"> | **3. Chop the octave.** Doubling a frequency gives the "same" note. The simplest ratio inside that octave is 3/2, the fifth. Stack it again and again, and the notes of the first keyboards fall out. |
| <img src="docs/circle.png" width="420" alt="The loop doesn't quite close"> | **4. The loop doesn't quite close.** Twelve fifths should bring you home to 220 Hz but land on 223 Hz: the Pythagorean comma. Equal temperament shares that error across all twelve steps. That compromise is your piano. |
| <img src="docs/scales.png" width="420" alt="Every scale is a shape"> | **5. Every scale is a shape.** A scale is a pattern of distances, not a list of notes. Pick Western pop, blues, Hijaz, Andalusian, gōng, hirajōshi, Egyptian or whole tone, and listen. |

## How it's built

- **SvelteKit + Svelte 5 runes**, prerendered to a fully static site (`@sveltejs/adapter-static`). No backend, no tracking, no runtime dependencies.
- **Scroll-driven storytelling.** Each long section maps scroll progress to what is on screen. One shared wave layer and one shared keyboard are pinned to the viewport and hand off between sections, so the drawing you were looking at *becomes* the next one instead of being replaced.
- **Web Audio, by hand** ([`src/lib/audio.ts`](src/lib/audio.ts)):
  - `Tone`: a sine oscillator with click-free fades and frequency glides.
  - `HarmonicSeries`: a fundamental plus any set of whole-number harmonics, each quieter than the last like a real string, added and removed live.
  - `Melody`: seven Salamander Grand Piano samples, retuned to any note with `playbackRate`, with short fades so the tails don't pile up.
- **SVG everywhere**: strings, waves, the pitch line and the circle are plain SVG driven by reactive state, so they stay crisp at any size.

```
src/
├── routes/+page.svelte      the story: sections + the shared wave and keyboard layers
└── lib/
    ├── sections/            one component per chapter
    ├── comps/               Wave, VerticalString, PianoKeys, PitchLine…
    ├── audio.ts             Tone, HarmonicSeries, Melody
    └── styles/global.css    palette, type scale, keyboard band
```

## Run it locally

```sh
npm install
npm run dev        # http://localhost:5173
npm run check      # svelte-check + TypeScript
npm run build      # static site in build/
```

Every push to `main` is type-checked, built and deployed to GitHub Pages by [`.github/workflows/pages.yml`](.github/workflows/pages.yml). To host it under a sub-path, set `BASE_PATH` (for example `BASE_PATH=/overtone npm run build`).

## Contributing

Ideas, corrections and new scales are welcome: open an issue or a pull request. The one rule of the explainer: never use a term before the page has shown what it means.

## Credits

Piano samples: [Salamander Grand Piano](https://github.com/Tonejs/audio/tree/master/salamander) by Alexander Holm, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Code: [MIT](LICENSE).
