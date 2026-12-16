<script lang="ts">
	import { fade } from 'svelte/transition';
	import PitchLine from '$lib/comps/PitchLine.svelte';
	import { Tone } from '$lib/audio';
	import { pianoHandoffState } from '$lib/pianoHandoffState.svelte';

	let {
		pianoSlotRef = $bindable(null)
	}: { pianoSlotRef?: HTMLElement | null } = $props();

	const NOTE_HZ = 220;
	const THIRD_HARMONIC = NOTE_HZ * 3; // 660 — overshoots the octave
	const FOLDED_THIRD = THIRD_HARMONIC / 2; // 330 — folded back inside

	// Folds any Hz back into the home octave [NOTE_HZ, NOTE_HZ*2) by repeated
	// halving — the same move as FOLDED_THIRD, generalized for ratios that
	// overshoot by more than one octave. Reports how many halvings it took,
	// so each step can say exactly what it divided by (÷2, ÷4, ÷8, ...).
	function foldIntoOctave(hz: number) {
		let folds = 0;
		while (hz >= NOTE_HZ * 2) {
			hz /= 2;
			folds++;
		}
		while (hz < NOTE_HZ) hz *= 2;
		return { foldedHz: hz, folds };
	}

	// Stacking the 3/2 ratio on itself, n times, is the generator: each step
	// is a new fifth on top of the last, folded back home. Stops at 12
	// because the 12th stacked fifth lands almost exactly back on NOTE_HZ
	// (223 Hz vs. 220 Hz) — the Pythagorean comma.
	const FIFTH_STEPS = Array.from({ length: 12 }, (_, i) => {
		const n = i + 1;
		const raw = NOTE_HZ * 1.5 ** n;
		const { foldedHz, folds } = foldIntoOctave(raw);
		return { n, raw, foldedHz, divisor: 2 ** folds };
	});

	// NOTE_HZ is A — this is just the standard letter-name convention,
	// applied once the 11 fifths (plus the fundamental) have filled the
	// octave with the same 12 notes a piano keyboard has. Each folded Hz is
	// within a fraction of a semitone of its equal-tempered position, so
	// nearest-semitone rounding reliably picks the right name.
	const NOTE_NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];
	function noteName(hz: number) {
		const semitones = Math.round(12 * Math.log2(hz / NOTE_HZ));
		return NOTE_NAMES[((semitones % 12) + 12) % 12];
	}
	function isNatural(hz: number) {
		return !noteName(hz).includes('#');
	}

	// The seven notes that ended up with plain letters — the white keys.
	// These are shown and named up front, because that's the honest order:
	// people settled on these seven by ear over centuries, and only later
	// noticed that stacking fifths reproduces exactly this set. The
	// stacking sequence below then arrives as the explanation for them,
	// not as the route by which they were discovered.
	//
	// Taken from the fifths themselves (not equal temperament) so that when
	// a stacking step lands on one of these, it lands exactly on the dot
	// already drawn rather than a hair beside it.
	const NATURAL_HZ = [NOTE_HZ, ...FIFTH_STEPS.slice(0, 11).map((s) => s.foldedHz)]
		.filter((hz) => isNatural(hz))
		.sort((a, b) => a - b);

	// Steps 2–11 all land inside the octave and stay; step 1 (E) is already
	// on screen from the found/fold beats, and step 12 is the near-miss
	// that ends the sequence. Revealed in true stacking order — no
	// reordering, so the exponents simply count up.
	const STACK_STEPS = FIFTH_STEPS.slice(1, 11); // n=2..11
	const SHARP_STEPS = FIFTH_STEPS.slice(0, 11).filter((step) => !isNatural(step.foldedHz));

	// All doubles of NOTE_HZ within the audible range, both directions, ordered
	// by distance from NOTE_HZ so the nearest doubles fade in first.
	const DOUBLES = (() => {
		const out: number[] = [];
		let hz = NOTE_HZ;
		while (hz >= 20) {
			out.push(hz);
			hz /= 2;
		}
		hz = NOTE_HZ * 2;
		while (hz <= 20000) {
			out.push(hz);
			hz *= 2;
		}
		return out.sort((a, b) => Math.abs(a - NOTE_HZ) - Math.abs(b - NOTE_HZ));
	})();

	let wrapperEl: HTMLElement | null = null;
	let pitchVisualEl: HTMLElement | null = $state(null);
	let circleVisualEl: HTMLElement | null = $state(null);
	let circleGeometry = $state({ x: 500, y: 150, radius: 300 });
	let scrollProgress = $state(0);

	// Named beats as slices of a scroll range measured in arbitrary "units"
	// (not yet normalized to 0–1) — this keeps each beat's scroll-distance
	// consistent even as more beats are appended after it. WRAPPER_UNITS is
	// the total; beatProgress below divides through by it.
	const RAW_BEATS = {
		oneNote: [0.04, 0.07],
		allDoubles: [0.09, 0.18],
		morphToLog: [0.2, 0.28],
		octaves: [0.3, 0.34],
		zoom: [0.36, 0.41],
		slices7: [0.43, 0.46],
		slices12: [0.47, 0.5],
		slices31: [0.51, 0.54],
		slicesGone: [0.55, 0.57],
		widen: [0.57, 0.62],
		ratioOctave: [0.64, 0.68],
		thirdHarmonic: [0.7, 0.76],
		fold: [0.78, 0.85],
		found: [0.87, 0.99],
		// Back to the single reference octave before stacking fifths — the
		// widen beat earlier opened the view to 5 octaves so 3/1 had room to
		// land; that context isn't needed for the generator, and a full
		// octave's worth of open space keeps 12 dots from feeling cramped.
		renarrow: [1.01, 1.06]
	};

	// Each beat gets the same unit-width as a typical earlier beat (~0.05)
	// so the pacing stays consistent with the rest of the section.
	const FIFTH_BEAT_WIDTH = 0.05;
	const FIFTH_BEAT_GAP = 0.02;
	let cursor = RAW_BEATS.renarrow[1] + FIFTH_BEAT_GAP;
	// The seven notes people settled on by ear appear first, already named
	// — the starting point the fifths will go on to explain.
	(RAW_BEATS as Record<string, number[]>).showNaturals = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	(RAW_BEATS as Record<string, number[]>).naturalsNamed = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// Brackets under the seven letters, before any sharps exist: five wide
	// gaps, two tight ones (B-C, E-F), highlighted. No vocabulary yet — this
	// only plants the observation that the seven were never evenly spaced,
	// so the stacking sequence below has something to pay off when its new
	// notes land in the wide gaps and never in the tight ones.
	(RAW_BEATS as Record<string, number[]>).naturalGaps = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// A historical aside once the keyboard's white keys are visible below —
	// this is where those seven notes actually came from, before any math.
	(RAW_BEATS as Record<string, number[]>).pianoFact = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// Then the generator runs in true stacking order, n=2..11. Each step
	// either lands on one of the seven already on screen (confirming it) or
	// in one of the gaps between them (a note with no letter yet).
	for (const step of STACK_STEPS) {
		(RAW_BEATS as Record<string, number[]>)[`stack${step.n}`] = [cursor, cursor + FIFTH_BEAT_WIDTH];
		cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	}
	// The near-return opens the tuning story: show the mismatch, then
	// distribute it across the fifths before returning to the keyboard.
	(RAW_BEATS as Record<string, number[]>).fifth12 = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	for (const [name, duration] of [
		['circleWrap', 0.07], ['circleWalk', 0.18], ['commaGap', 0.08],
		['temperFifths', 0.12], ['equalTuning', 0.08], ['circleUnroll', 0.07]
	] as const) {
		(RAW_BEATS as Record<string, number[]>)[name] = [cursor, cursor + duration];
		cursor += duration + FIFTH_BEAT_GAP;
	}
	// Start bending while the red 223 Hz arrival is still on screen.
	(RAW_BEATS as Record<string, number[]>).circleWrap[0] =
		(RAW_BEATS as Record<string, number[]>).fifth12[0] + 0.025;
	// Retire the near-duplicate only after its mismatch has been explained.
	(RAW_BEATS as Record<string, number[]>).removeTwelfth =
		(RAW_BEATS as Record<string, number[]>).circleUnroll;
	// The five gap-fillers get named last — added after the seven letters
	// were already in use, so they borrow a neighbor's letter with a sharp
	// rather than getting letters of their own.
	(RAW_BEATS as Record<string, number[]>).nameSharps = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// The closing summary — all twelve notes, named — gets its own beat
	// rather than just trailing scroll room, so it's actually reachable as
	// a distinct stage.
	(RAW_BEATS as Record<string, number[]>).summary = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// Now that all 12 notes are on screen and named, name the gap between
	// each pair of neighbors too: brackets appear under every one of the 11
	// consecutive gaps in the octave, introducing "semitone" (the smallest
	// gap) and "tone" (two of them) as properties of the pitch space itself,
	// not the keyboard below it.
	(RAW_BEATS as Record<string, number[]>).semitones = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// The keyboard grows from one octave to three — the same seven-then-
	// five pattern, just repeated — while nothing else changes.
	(RAW_BEATS as Record<string, number[]>).extendPiano = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// The payoff: this is the same "equal distance, equal doubling" idea
	// the pitch line taught at the very start of the section, just built
	// out of physical keys instead of dots.
	(RAW_BEATS as Record<string, number[]>).pianoIsLog = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// The closing wrinkle: three octaves means three A's on screen, and
	// "A" alone can't say which is which anymore. Scientific pitch notation
	// numbers them by octave — 220 Hz is A3, its double is A4 — appended
	// once the letters/sharps alone would already be ambiguous.
	(RAW_BEATS as Record<string, number[]>).octaveNumbers = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// The last wrinkle: every black key actually has two names. A flat means
	// "one semitone below," so the same key reached from the letter above
	// (Bb) lands on exactly the key already named A# from below. Framed as
	// "same key on this keyboard" — not reopening the earlier Pythagorean-
	// comma nuance about fifths vs. equal temperament.
	(RAW_BEATS as Record<string, number[]>).flats = [cursor, cursor + FIFTH_BEAT_WIDTH];
	cursor += FIFTH_BEAT_WIDTH + FIFTH_BEAT_GAP;
	// A closing runway with no beat in it: the line and caption fade out here,
	// while the stage is still locked in place. The keyboard is the one thing
	// on this page that doesn't move with its section — it's a fixed layer
	// that carries on into Scales — so anything that scrolls away has to be
	// gone before the stage releases, or it travels up across the keys on its
	// way out. What the reader sees instead is the text leaving and the
	// keyboard staying.
	const EXIT_FADE_WIDTH = 0.03;
	(RAW_BEATS as Record<string, number[]>).exit = [cursor, cursor + EXIT_FADE_WIDTH];
	cursor += EXIT_FADE_WIDTH;
	const WRAPPER_UNITS = cursor;

	// Normalize every beat down to the 0–1 range scrollProgress actually
	// moves through, now that the full unit range (including the appended
	// fifth beats) is known.
	const BEATS = Object.fromEntries(
		Object.entries(RAW_BEATS).map(([name, [from, to]]) => [
			name,
			[from / WRAPPER_UNITS, to / WRAPPER_UNITS]
		])
	) as Record<string, number[]>;

	// The original section (before the fifth-stacking beats were appended)
	// spanned 0.99 units over 1300vh — this preserves that same scroll pace
	// per unit for however many units the section now spans.
	const VH_PER_UNIT = 1300 / 0.99;
	const wrapperHeight = WRAPPER_UNITS * VH_PER_UNIT;

	function smoothstep(x: number) {
		const t = Math.min(1, Math.max(0, x));
		return t * t * (3 - 2 * t);
	}

	function beatProgress([from, to]: number[]) {
		return smoothstep((scrollProgress - from) / (to - from));
	}

	function update() {
		if (!wrapperEl) return;
		const box = wrapperEl.getBoundingClientRect();
		const total = box.height - window.innerHeight;
		const scrolled = -box.top;
		scrollProgress = total <= 0 ? 0 : Math.min(1, Math.max(0, scrolled / total));
		if (pitchVisualEl && circleVisualEl) {
			const line = pitchVisualEl.getBoundingClientRect();
			const circle = circleVisualEl.getBoundingClientRect();
			if (circle.width > 0) {
				const scale = 1000 / line.width;
				// The existing PitchLine SVG stays mounted at its original size.
				// Express the circle destination in that same SVG's coordinates.
				circleGeometry = {
					x: (circle.left + circle.width / 2 - line.left) * scale,
					y: (circle.top + circle.height / 2 - line.top) * scale,
					radius: circle.width * 142 / 440 * scale
				};
			}
		}
	}

	$effect(() => {
		update();
		window.addEventListener('scroll', update, { passive: true });
		window.addEventListener('resize', update);
		return () => {
			window.removeEventListener('scroll', update);
			window.removeEventListener('resize', update);
		};
	});

	$effect(() => {
		if (!pitchVisualEl || !circleVisualEl) return;
		const observer = new ResizeObserver(update);
		observer.observe(pitchVisualEl);
		observer.observe(circleVisualEl);
		return () => observer.disconnect();
	});

	let circleWrap = $derived(beatProgress(BEATS.circleWrap));
	let circleUnroll = $derived(beatProgress(BEATS.circleUnroll));
	let circlePresence = $derived(circleWrap * (1 - circleUnroll));
	let circleWalk = $derived(beatProgress(BEATS.circleWalk));
	let circleGap = $derived(beatProgress(BEATS.commaGap));
	let temperamentMix = $derived(beatProgress(BEATS.temperFifths));
	let circlePhase = $derived(
		scrollProgress < BEATS.circleWalk[0] ? 0 :
		scrollProgress < BEATS.commaGap[0] ? 1 :
		scrollProgress < BEATS.temperFifths[0] ? 2 :
		scrollProgress < BEATS.equalTuning[0] ? 3 :
		scrollProgress < BEATS.circleUnroll[0] ? 4 : 5
	);
	const TUNING_COPY = [
		{ title: '(3/2)¹² → 223 Hz', detail: 'Another A — just above our 220 Hz start. Bend the octave into a circle and watch the red note.' },
		{ title: 'A fifth: multiply by 3/2.', detail: 'Twelve jumps around the same octave. Do we get home?' },
		{ title: 'Almost home. But not quite.', detail: '223 Hz instead of 220 Hz. This mismatch is the Pythagorean comma.' },
		{ title: 'Share the mismatch.', detail: 'Narrow every fifth by the same tiny amount, until the loop closes.' },
		{ title: 'Equal temperament.', detail: 'Twelve equal steps. Each fifth is slightly smaller than a pure 3:2 ratio, so the same pattern works from every note.' },
		{ title: 'The piano’s tuning is a compromise.', detail: 'Now unroll the circle: these are the twelve evenly spaced notes on our keyboard.' }
	];

	// Continue on the tempered pitch line after the circle has explained
	// why its pure, fifth-derived frequencies need a small adjustment.
	function temperedHz(hz: number) {
		const semitone = Math.round(12 * Math.log2(hz / NOTE_HZ));
		return hz * (NOTE_HZ * 2 ** (semitone / 12) / hz) ** temperamentMix;
	}

	let oneNoteMix = $derived(beatProgress(BEATS.oneNote));
	let allDoublesMix = $derived(beatProgress(BEATS.allDoubles));
	let logMix = $derived(beatProgress(BEATS.morphToLog));
	let bracketOpacity = $derived(beatProgress(BEATS.octaves));
	let zoomMix = $derived(beatProgress(BEATS.zoom));

	// Ticks fade in/out per slice-count beat, cycling through counts that all
	// feel equally arbitrary — there's no reason to stop at any one of them.
	let sliceState = $derived.by(() => {
		const s7 = beatProgress(BEATS.slices7);
		const s12 = beatProgress(BEATS.slices12);
		const s31 = beatProgress(BEATS.slices31);
		const gone = beatProgress(BEATS.slicesGone);

		if (gone > 0.01) return { count: 31, opacity: 1 - gone };
		if (s31 > 0.01) return { count: 31, opacity: s31 };
		if (s12 > 0.01) return { count: 12, opacity: s12 };
		return { count: 7, opacity: s7 };
	});

	// Widens the visible window from 2 octaves (the zoomed-in single octave)
	// to 5, so later ratio jumps like 3/1 (which lands outside a single
	// octave) have room to land on screen instead of hugging the edge. Then
	// narrows past that starting point, down to where the reference octave
	// fills 95% of the plot width (a window of 1/0.95 octaves), before the
	// fifth-stacking sequence — every one of those lands inside it, and the
	// extra width just leaves 12 accumulating dots feeling small and
	// scattered.
	const NARROW_ZOOM_OCTAVES = 1 / 0.95;
	let widenMix = $derived(beatProgress(BEATS.widen));
	let renarrowMix = $derived(beatProgress(BEATS.renarrow));
	// Holds at the narrow single-octave window through the stacking and naming
	// beats, then widens back out during extendPiano — kept equal to
	// pianoOctaves below so the line above and the keyboard below unzoom
	// together, never one ahead of the other.
	let zoomOctaves = $derived(
		2 + widenMix * 3 - renarrowMix * (5 - NARROW_ZOOM_OCTAVES) + 2 * beatProgress(BEATS.extendPiano)
	);

	let thirdArcOpacity = $derived(beatProgress(BEATS.thirdHarmonic));
	// The 2/1 arc fades out exactly as 3/1 fades in — one ratio being explored
	// at a time — rather than both lingering on screen together.
	let ratioOctaveArcOpacity = $derived(beatProgress(BEATS.ratioOctave) * (1 - thirdArcOpacity));
	let foldMix = $derived(beatProgress(BEATS.fold));
	let foundArcOpacity = $derived(beatProgress(BEATS.found));

	// The 660Hz dot slides toward 330Hz as the fold beat progresses — the same
	// halving move from the octave-collapse beat, now generating a note
	// instead of just repeating one.
	let foldedHz = $derived(THIRD_HARMONIC - (THIRD_HARMONIC - FOLDED_THIRD) * foldMix);

	// Each stacking step's arc/dot fades in on its own beat, in true order
	// (n=2..11), and then stays — unlike the earlier cross-fades, these
	// accumulate, since the point is watching the octave fill up. Step 12
	// uses BEATS.fifth12 directly. Indexed by n (1-based → array index
	// n-1), matching FIFTH_STEPS, with 0 for step 1 (E), which is driven
	// separately by foldMix/foundArcOpacity instead.
	let fifthOpacities = $derived(
		FIFTH_STEPS.map((step) => {
			if (step.n === 1) return 0;
			if (step.n === 12) return beatProgress(BEATS.fifth12);
			return beatProgress(BEATS[`stack${step.n}`] ?? [0, 0]);
		})
	);

	// After the 12th fifth is shown landing almost on the fundamental, it
	// fades back out — this mix drives that removal.
	let removeTwelfthMix = $derived(beatProgress(BEATS.removeTwelfth));

	// The seven letters arrive up front, before any stacking; the five
	// gap-fillers are named at the very end, once the stacking has put
	// them on screen. Arcs stay hidden until the stacking actually starts,
	// and fade out again for the final naming.
	let showNaturalsMix = $derived(beatProgress(BEATS.showNaturals));
	let naturalsNamedMix = $derived(beatProgress(BEATS.naturalsNamed));
	let nameSharpsMix = $derived(beatProgress(BEATS.nameSharps));
	let stackingStartedMix = $derived(beatProgress(BEATS[`stack${STACK_STEPS[0].n}`]));
	// Hidden while the seven letters are being introduced (showNaturals
	// through the start of stacking), and again for the final naming.
	let arcsHiddenMix = $derived(
		Math.max(showNaturalsMix * (1 - stackingStartedMix), nameSharpsMix)
	);

	// The keyboard below mirrors the pitch line exactly: white keys fade in
	// with showNaturalsMix (the same beat that puts the seven named dots on
	// the line above), black keys with nameSharpsMix (the same beat that
	// names the five gap-fillers) — same mixes driving both visuals, so
	// they can't drift out of sync with each other.
	let pianoKeys = $derived([
		...['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) => ({ name, opacity: showNaturalsMix })),
		...['A#', 'C#', 'D#', 'F#', 'G#'].map((name) => ({ name, opacity: nameSharpsMix }))
	]);

	// Grows from one octave to three during extendPiano, then holds — the
	// same twelve keys, just repeated, so every copy of a given note keeps
	// sharing one opacity from pianoKeys above.
	let pianoOctaves = $derived(1 + 2 * beatProgress(BEATS.extendPiano));

	// PianoKeys always renders its octave copies left to right starting from
	// index 0 = the reference octave (NOTE_HZ, A3) — growth only ever adds
	// copies on the right, so the leftmost copy never shifts. That fixes the
	// numbering: copy 0 is A3-A4, copy 1 is A4-A5, copy 2 is A5-A6.
	const REFERENCE_OCTAVE_NUMBER = 3;
	let octaveNumbersMix = $derived(beatProgress(BEATS.octaveNumbers));
	let flatsMix = $derived(beatProgress(BEATS.flats));

	// Every bracket below is positioned from the same Pythagorean, fifth-derived
	// Hz values the dots themselves use (not equal temperament), so each one
	// lines up exactly under its two dots rather than a hair beside them.

	// Gaps between the seven letters, before any sharp exists. Five are wide,
	// two (B-C and E-F) are tight; the tight pair is drawn in the accent
	// colour so the unevenness reads without needing a word for it yet.
	const NATURAL_GAPS = NATURAL_HZ.map((fromHz, i) => {
		const toHz = i + 1 < NATURAL_HZ.length ? NATURAL_HZ[i + 1] : NOTE_HZ * 2;
		const isTight = Math.round(12 * Math.log2(toHz / fromHz)) === 1;
		return { fromHz, toHz, ...(isTight ? { color: 'var(--color-accent)' } : {}) };
	});

	// The same octave once all twelve notes exist: twelve gaps, every one the
	// same size, each labelled so the repetition itself carries the point.
	const ALL_TWELVE_HZ = [NOTE_HZ, ...FIFTH_STEPS.slice(0, 11).map((s) => s.foldedHz)].sort(
		(a, b) => a - b
	);
	const SEMITONE_GAPS = ALL_TWELVE_HZ.map((fromHz, i) => ({
		fromHz,
		toHz: i + 1 < ALL_TWELVE_HZ.length ? ALL_TWELVE_HZ[i + 1] : NOTE_HZ * 2,
		label: 'semitone'
	}));
	// One tone drawn above the line, spanning A to B — two semitones with A#
	// between them. Having both on screen at once is what makes "a tone is two
	// semitones" a thing you can see rather than a definition to memorise.
	const TONE_SPAN = [
		{ fromHz: NOTE_HZ, toHz: ALL_TWELVE_HZ[2], label: 'tone', above: true }
	];

	let naturalGapsMix = $derived(beatProgress(BEATS.naturalGaps));
	let semitoneGapsMix = $derived(beatProgress(BEATS.semitones));
	// The seven-letter brackets fade out as the stacking begins (the dots are
	// about to get crowded), and the twelve-gap set takes over much later.
	let intervals = $derived(semitoneGapsMix > 0.01 ? [...SEMITONE_GAPS, ...TONE_SPAN] : NATURAL_GAPS);
	let intervalsOpacity = $derived(
		Math.max(naturalGapsMix * (1 - stackingStartedMix), semitoneGapsMix)
	);

	// Once the keyboard widens out, the line above has said everything it
	// can: the axis, dots and semitone/tone brackets fade, but the octave
	// brackets stay — a reminder of which octave this still is, right up
	// until the closing caption reframes the keyboard as this same line,
	// physically built.
	let extendMix = $derived(beatProgress(BEATS.extendPiano));
	let pitchLineDim = $derived(1 - extendMix);
	// The line gives up width to make room for the keyboard band. Once that
	// band opens there is no longer room above it for a full 90vw line, and
	// cropping the line instead would cut the note labels that sit just
	// under the axis — narrowing scales the whole drawing down, so nothing
	// is lost. It happens over the renarrow beat, the same beat that pulls
	// the view back to one octave, so the line makes room in one move.
	let pitchLineWidth = $derived(`${90 - 26 * renarrowMix}vw`);
	// The octave bracket sits in roughly the top third of PitchLine's fixed
	// 1000×240 viewBox (AXIS_Y - 90 = 60px down, of 240 total). Cropping
	// `.visual` down to that same fraction of its own natural height —
	// rather than scaling the whole box shorter — keeps the bracket at its
	// native size and hard against the top edge, instead of floating in a
	// shrunk box with padding above and below it.
	let pitchLineHeight = $derived(
		`calc(${pitchLineWidth} * 240 / 1000 * ${1 - extendMix * (1 - 0.33)})`
	);
	// The keyboard band is a fixed size (see --piano-height in global.css) —
	// what changes here is only how much of it the keyboard fills. This
	// opens the empty band in the layout over the renarrow beat, before any
	// key has faded in, so the room is already there when the keyboard
	// arrives instead of the caption being shoved down under it.
	let pianoBandMix = $derived(renarrowMix);
	// Keys stretch taller (not wider) over the same beat — PianoKeys' own
	// viewBox grows with pianoOctaves for width; this feeds it an
	// independent height multiplier for the vertical stretch.
	let pianoHeightScale = $derived(1 + extendMix * 1.4);
	// Everything this section owns leaves together on the closing runway. The
	// keyboard stays, but the two labellings this section added to it — octave
	// numbers and flat names — are its own, so they retire with it rather than
	// blinking off later when Scales takes the keyboard over.
	let exitMix = $derived(beatProgress(BEATS.exit));
	// `.stage`'s gap is a fixed length, so it doesn't shrink along with
	// `.visual` on its own — this pulls it down to nothing over the same
	// beat, so the piano closes the gap instead of floating a fixed
	// distance below the now-much-shorter line.
	let pitchLineGap = $derived(`${(1 - extendMix) * 2.5}rem`);

	// The fundamental fades in first; the rest of the doubles fade in one after
	// another, staggered across the allDoubles beat, ordered by nearness.
	let visibleDoubles = $derived(
		[
			...DOUBLES.map((hz, i) => {
				if (hz === NOTE_HZ) return { hz, opacity: oneNoteMix };
				const stagger = i / DOUBLES.length;
				const local = smoothstep((allDoublesMix - stagger) / (1 - stagger));
				return { hz, opacity: local };
			}).filter((d) => d.opacity > 0.01),
			...(thirdArcOpacity > 0.01 ? [{ hz: foldedHz, opacity: thirdArcOpacity }] : []),
			// The seven letters, in place before any stacking starts. Where a
			// stacking step later lands on one of these, both entries share
			// the same hz and merge into a single dot.
			...NATURAL_HZ.map((hz) => ({ hz, opacity: showNaturalsMix })).filter(
				(d) => d.opacity > 0.01
			),
			// Steps 2–11 land and stay. Step 12 lands too, then fades back out
			// once removeTwelfthMix kicks in — it's shown before it's removed.
			...FIFTH_STEPS.filter((step) => step.n >= 2 && step.n <= 11)
				.map((step) => ({ hz: step.foldedHz, opacity: fifthOpacities[step.n - 1] }))
				.filter((d) => d.opacity > 0.01),
			// Marked red — this is the note about to be discarded as redundant.
			...(fifthOpacities[11] > 0.01
				? [
						{
							hz: FIFTH_STEPS[11].foldedHz,
							opacity: fifthOpacities[11] * (1 - removeTwelfthMix),
							color: 'var(--color-warn)'
						}
					]
				: [])
		]
			// A stacking step can land on a note the seven letters already put
			// on screen. Both entries carry the same hz, so collapse them into
			// one dot (brightest wins) — PitchLine keys dots by hz.
			.reduce<{ hz: number; opacity: number; color?: string }[]>((out, d) => {
				const existing = out.find((o) => Math.abs(o.hz - d.hz) < 0.001);
				if (!existing) return [...out, d];
				if (d.opacity > existing.opacity) Object.assign(existing, d);
				return out;
			}, [])
			.map((d) => {
				// Only notes inside the reference octave get letter names — the
				// doubles off to either side stay labeled by Hz. The seven
				// letters are named up front; the five gap-fillers only get
				// names at the very end, once they've been generated.
				const inOctave = d.hz >= NOTE_HZ && d.hz < NOTE_HZ * 2;
				if (!inOctave) return d;
				if (d.color === 'var(--color-warn)') return { ...d, name: 'A' };
				const mix = isNatural(d.hz) ? naturalsNamedMix : nameSharpsMix;
				return mix > 0.01 ? { ...d, name: noteName(d.hz) } : d;
			})
			.filter((d) => d.opacity > 0.01)
	);

	let ratioArcs = $derived(
		[
			{ fromHz: NOTE_HZ, toHz: NOTE_HZ * 2, opacity: ratioOctaveArcOpacity, label: '2/1' },
			{ fromHz: NOTE_HZ, toHz: THIRD_HARMONIC, opacity: thirdArcOpacity * (1 - foldMix), label: '3/1' },
			{
				fromHz: THIRD_HARMONIC,
				toHz: foldedHz,
				opacity: foldMix * (1 - foundArcOpacity),
				label: '÷2 — back in our octave'
			},
			// The clean result, once the messy ×3-then-÷2 journey has served its
			// purpose: this is the ratio we'll reuse to generate the next notes.
			{ fromHz: NOTE_HZ, toHz: FOLDED_THIRD, opacity: foundArcOpacity, label: '3/2' },
			// Steps 2–12: each stacks another 3/2 on the last, folded home. These
			// accumulate rather than cross-fade, so the octave visibly fills up.
			// Peaks cycle through a few heights so the 11 labels fan out instead
			// of stacking on top of each other.
			// No on-canvas label here — with 11+ arcs accumulating, per-arc text
			// crowds badly. The caption already spells out (3/2)^n ÷d per step.
			// Step 12's arc fades out along with its dot once it's shown to be
			// redundant, same as the dot above.
			...FIFTH_STEPS.filter((step) => step.n >= 2).map((step, i) => ({
				fromHz: NOTE_HZ,
				toHz: step.foldedHz,
				opacity: step.n === 12 ? fifthOpacities[11] * (1 - removeTwelfthMix) : fifthOpacities[step.n - 1],
				peak: 0.35 + 0.65 * ((i % 6) / 5),
				...(step.n === 12 ? { color: 'var(--color-warn)' } : {})
			}))
		]
			// Every arc fades out together during each naming wave — how a note
			// was found stops being the point once it's being named — then
			// reappears as the generator resumes for step 12.
			.map((arc) => ({ ...arc, opacity: arc.opacity * (1 - arcsHiddenMix) }))
	);

	let playing = $state(false);
	const tone = new Tone();

	function toggle() {
		if (playing) {
			tone.stop();
		} else {
			tone.start(NOTE_HZ);
		}
		playing = !playing;
	}

	let captionStage = $derived.by(() => {
		if (scrollProgress < BEATS.oneNote[0]) return 0;
		if (scrollProgress < BEATS.allDoubles[0]) return 1;
		if (scrollProgress < BEATS.morphToLog[0]) return 2;
		if (scrollProgress < BEATS.octaves[0]) return 3;
		if (scrollProgress < BEATS.zoom[0]) return 4;
		if (scrollProgress < BEATS.slicesGone[0]) return 5;
		if (scrollProgress < BEATS.ratioOctave[0]) return 6;
		if (scrollProgress < BEATS.thirdHarmonic[0]) return 7;
		if (scrollProgress < BEATS.fold[0]) return 8;
		if (scrollProgress < BEATS.found[0]) return 9;
		if (scrollProgress < BEATS.renarrow[0]) return 10;
		if (scrollProgress < BEATS.showNaturals[0]) return 11;
		if (scrollProgress < BEATS.naturalsNamed[0]) return 12;
		if (scrollProgress < BEATS.naturalGaps[0]) return 13;
		if (scrollProgress < BEATS.pianoFact[0]) return 14;
		if (scrollProgress < BEATS[`stack${STACK_STEPS[0].n}`][0]) return 15;
		// One stage per stacking step, in true order n=2..11: stages 16..25.
		for (let i = 0; i < STACK_STEPS.length; i++) {
			const nextBeat = STACK_STEPS[i + 1]
				? BEATS[`stack${STACK_STEPS[i + 1].n}`][0]
				: BEATS.fifth12[0];
			if (scrollProgress < nextBeat) return 16 + i;
		}
		const fifth12Stage = 16 + STACK_STEPS.length;
		if (scrollProgress < BEATS.circleWrap[0]) return fifth12Stage;
		if (scrollProgress < BEATS.nameSharps[0]) return fifth12Stage + 1;
		if (scrollProgress < BEATS.summary[0]) return fifth12Stage + 2;
		if (scrollProgress < BEATS.semitones[0]) return fifth12Stage + 3;
		if (scrollProgress < BEATS.extendPiano[0]) return fifth12Stage + 4;
		if (scrollProgress < BEATS.pianoIsLog[0]) return fifth12Stage + 5;
		if (scrollProgress < BEATS.octaveNumbers[0]) return fifth12Stage + 6;
		if (scrollProgress < BEATS.flats[0]) return fifth12Stage + 7;
		return fifth12Stage + 8;
	});

	// Which stacking step (index into STACK_STEPS) the current caption
	// stage corresponds to, for stages 16..(15+STACK_STEPS.length).
	let currentStackStep = $derived(STACK_STEPS[captionStage - 16]);

	// Publish this section's current piano state to the shared handoff store
	// on every change, so +page.svelte can render the one shared keyboard
	// with these exact props while PitchSpace is the active section.
	$effect(() => {
		pianoHandoffState.setPitchSpace({
			keys: pianoKeys,
			octaves: pianoOctaves,
			heightScale: pianoHeightScale,
			octaveNumberBase: REFERENCE_OCTAVE_NUMBER,
			octaveNumberOpacity: octaveNumbersMix * (1 - exitMix),
			flatsOpacity: flatsMix * (1 - exitMix),
			steps: [],
			playingSemitone: -1,
			opacity: captionStage >= 11 ? Math.max(showNaturalsMix, nameSharpsMix) * (1 - circlePresence) : 0
		});
	});
</script>

<div class="wrapper" bind:this={wrapperEl} style="height: {wrapperHeight}vh">
	<div class="stage" style="gap: {pitchLineGap}">
			<div class="circle-story" style="opacity: {circlePresence > 0 ? 1 - circleUnroll : 0}" aria-hidden={circlePresence === 0}>
				<p class="circle-kicker" style="opacity: {circleWrap}">WHY THE LOOP DOESN’T QUITE CLOSE</p>
				<!-- Layout destination only. PitchLine itself draws the circle. -->
				<div class="circle-visual" bind:this={circleVisualEl} aria-hidden="true"></div>
				<div class="circle-copy">
					<h2>{TUNING_COPY[circlePhase].title}</h2>
					<p>{TUNING_COPY[circlePhase].detail}</p>
					{#if circlePhase === 4}
						<p class="tuning-footnote">Real acoustic pianos also adjust for the way their strings vibrate.</p>
					{/if}
				</div>
			</div>
		<div
			class="visual"
			bind:this={pitchVisualEl}
			style="width: {pitchLineWidth}; height: {pitchLineHeight}; opacity: {1 - exitMix}; overflow: {circlePresence > 0 ? 'visible' : 'hidden'}"
		>
			<PitchLine
				circleMix={circlePresence}
				{circleGeometry}
				circleWalk={circleWalk}
				circleGap={Math.max(circleGap, 1 - circleWalk)}
				{temperamentMix}
				doubles={visibleDoubles.map((dot) => ({ ...dot, id: dot.hz, hz: temperedHz(dot.hz) }))}
				{logMix}
				{bracketOpacity}
				{zoomMix}
				{zoomOctaves}
				referenceHz={NOTE_HZ}
				slices={sliceState}
				arcs={ratioArcs.filter((arc) => arc.opacity > 0.01).map((arc) => ({ ...arc, fromHz: temperedHz(arc.fromHz), toHz: temperedHz(arc.toHz) }))}
				intervals={intervals.map((interval) => ({ ...interval, fromHz: temperedHz(interval.fromHz), toHz: temperedHz(interval.toHz) }))}
				{intervalsOpacity}
				dimOpacity={pitchLineDim}
			/>
		</div>

		<!-- Empty slot only: the actual keyboard is one shared <PianoKeys>
		     instance rendered in +page.svelte, a fixed layer pinned to the
		     middle of the viewport, so the same piano element carries across
		     the boundary into Scales instead of being replaced by a second
		     instance. This box holds that band open here — nothing else is
		     ever laid out inside it — and opens it gradually, from nothing
		     before the keyboard exists to its full height by the time the
		     first keys fade in. -->
		<div
			bind:this={pianoSlotRef}
			class="piano"
			aria-hidden="true"
			style="height: calc(var(--piano-height) * {pianoBandMix})"
		></div>

		<div class="caption" style="opacity: {(1 - exitMix) * (circlePresence > 0 ? 0 : 1)}">
			<!-- Keyed on the stage so each caption is its own element: the one
			     leaving fades out and the next fades in just behind it, rather
			     than the text being swapped underneath the reader. Both live in
			     the same grid cell (see .copy), so neither moves the other while
			     they overlap. -->
			{#key captionStage}
				<div class="copy" in:fade={{ duration: 220, delay: 160 }} out:fade={{ duration: 180 }}>
					{#if captionStage === 0}
						<p class="text">Every pitch a human can hear.</p>
					{:else if captionStage === 1}
						<p class="text">{NOTE_HZ} Hz</p>
						<button class="play" onclick={toggle}>{playing ? 'Stop' : 'Play'}</button>
					{:else if captionStage === 2}
						<p class="text">The same note, doubled.</p>
					{:else if captionStage === 3}
						<p class="text">Linear &rarr; <strong>logarithmic</strong>.</p>
					{:else if captionStage === 4}
						<p class="text">One <strong>octave</strong>: exactly double.</p>
					{:else if captionStage === 5}
						<p class="text">{NOTE_HZ} Hz to {NOTE_HZ * 2} Hz</p>
					{:else if captionStage === 6}
						<p class="text">Chop it into how many pieces?</p>
					{:else if captionStage === 7}
						<p class="text"><strong>1/1</strong>. <strong>2/1</strong>: the octave.</p>
					{:else if captionStage === 8}
						<p class="text"><strong>3/1</strong>: {THIRD_HARMONIC} Hz</p>
					{:else if captionStage === 9}
						<p class="text"><strong>3/1 &rarr; 3/2</strong>: {FOLDED_THIRD} Hz</p>
					{:else if captionStage === 10}
						<p class="text"><strong>Found</strong>, not chosen.</p>
					{:else if captionStage === 11}
						<p class="text">Seven notes, settled by ear.</p>
					{:else if captionStage === 12}
						<p class="text"><strong>A, B, C, D, E, F, G</strong></p>
					{:else if captionStage === 13}
						<p class="text">The first keyboards: just these seven.</p>
					{:else if captionStage === 14}
						<p class="text"><strong>B to C</strong>, <strong>E to F</strong>: no gap.</p>
					{:else if captionStage === 15}
						<p class="text">Stack <strong>3/2</strong>. Watch where it lands.</p>
					{:else if captionStage <= 15 + STACK_STEPS.length}
						{@const step = currentStackStep}
						{@const landsOnLetter = isNatural(step.foldedHz)}
						<p class="text">
							<strong>(3/2)<sup>{step.n}</sup></strong> &rarr; {Math.round(step.foldedHz)} Hz
							{#if landsOnLetter}
								&mdash; <strong>{noteName(step.foldedHz)}</strong>
							{:else}
								&mdash; a new gap
							{/if}
						</p>
					{:else if captionStage === 16 + STACK_STEPS.length}
						<p class="text">
							<strong>(3/2)<sup>12</sup></strong> &rarr; {Math.round(FIFTH_STEPS[11].foldedHz)} Hz
						</p>
					{:else if captionStage === 17 + STACK_STEPS.length}
						<p class="text">Twelve notes. One tuning compromise.</p>
					{:else if captionStage === 18 + STACK_STEPS.length}
						<p class="text"><strong>A#, C#, D#, F#, G#</strong></p>
					{:else if captionStage === 19 + STACK_STEPS.length}
						<p class="text"><strong>A, A#, B, C, C#, D, D#, E, F, F#, G, G#</strong></p>
					{:else if captionStage === 20 + STACK_STEPS.length}
						<p class="text"><strong>Semitone</strong>. Two semitones: a <strong>tone</strong>.</p>
					{:else if captionStage === 21 + STACK_STEPS.length}
						<p class="text">The same twelve, repeated.</p>
					{:else if captionStage === 22 + STACK_STEPS.length}
						<p class="text">Equal distance, equal doubling.</p>
					{:else if captionStage === 23 + STACK_STEPS.length}
						<p class="text"><strong>A3</strong>, <strong>A4</strong>, <strong>A5</strong>&hellip;</p>
					{:else}
						<p class="text"><strong>A#</strong> = <strong>Bb</strong>. Same key.</p>
					{/if}
				</div>
			{/key}
		</div>
	</div>
</div>

<style>
	.circle-story {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: clamp(0.5rem, 2svh, 1.5rem);
		padding: clamp(1rem, 3vw, 2.5rem);
		pointer-events: none;
	}
	.circle-kicker {
		font-size: 0.7rem;
		letter-spacing: 0.14em;
		color: var(--color-text-muted);
		text-align: center;
		margin: 0;
	}
	.circle-visual {
		width: min(88vw, 32rem, 52svh);
		aspect-ratio: 440 / 420;
		flex-shrink: 0;
	}
	.circle-copy {
		text-align: center;
		max-width: 44rem;
		min-height: 9rem;
	}
	.circle-copy h2 { font-size: clamp(1.6rem, 4vw, 2.5rem); }
	.circle-copy p {
		font-size: clamp(0.95rem, 2vw, 1.15rem);
		color: var(--color-text-muted);
		max-width: 52ch;
		margin: 0.8rem auto 0;
	}
	.circle-copy .tuning-footnote { font-size: 0.75rem; }


	.wrapper {
		position: relative;
	}

	.stage {
		position: sticky;
		top: 0;
		height: 100svh;
		display: grid;
		/* Three rows: the line, the keyboard band, the caption. The outer two
		   are equal 1fr, which is what pins the band to the viewport's centre
		   line — exactly where the shared piano is drawn. While the band is
		   still closed (before the keyboard exists) the middle row is zero
		   high and the line and caption centre together, as they always
		   did. */
		grid-template-rows: minmax(0, 1fr) auto minmax(0, 1fr);
		justify-items: center;
		padding: var(--space-4);
		overflow: hidden;
	}

	.visual {
		grid-row: 1;
		z-index: 1;
		/* Sits on the band, growing upward. On a window too short for the
		   line's natural height, max-height crops it from the bottom rather
		   than letting it push into the keyboard's row. */
		align-self: end;
		max-height: 100%;
		overflow: hidden;
	}

	.visual :global(svg) {
		/* PitchLine's SVG keeps its natural aspect ratio here (unlike the
		   `preserveAspectRatio="none"` stretch used elsewhere) so shrinking
		   `.visual`'s height crops the bottom of the drawing away instead of
		   squashing everything into a shorter box — the octave bracket,
		   drawn near the top, stays full-size and pinned to the visible
		   edge as the box shrinks around it. */
		width: 100%;
		height: auto;
		display: block;
	}

	.piano {
		/* Exactly the band the fixed keyboard occupies — sized from the same
		   token it is, so the two can't drift apart. Height is set inline, so
		   the band can open as the keyboard arrives. */
		grid-row: 2;
		width: var(--piano-width);
	}

	.caption {
		grid-row: 3;
		align-self: start;
		display: grid;
		justify-items: center;
		min-height: 6rem;
	}

	/* Every stage's copy is placed in the same single grid cell, so the one
	   fading out and the one fading in sit on top of each other instead of
	   stacking up and shoving the layout around mid-crossfade. */
	.copy {
		grid-area: 1 / 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
	}

	.text {
		max-width: 56ch;
		font-size: var(--size-lede);
		color: var(--color-text-muted);
		text-align: center;
		margin: 0;
	}

	.text strong {
		color: var(--color-text);
		font-weight: 600;
	}


	.play {
		font-family: var(--font-sans);
		font-size: 1.05rem;
		padding: 0.7rem 1.3rem;
		border-radius: 999px;
		border: 1px solid var(--color-border);
		background: var(--color-bg);
		color: var(--color-text);
		cursor: pointer;
	}

	.play:hover {
		border-color: var(--color-accent);
		color: var(--color-accent);
	}
</style>
