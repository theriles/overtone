<script lang="ts">
	import type { PianoKey } from '$lib/pianoHandoffState.svelte';
	// A piano keyboard, white keys and black keys drawn with real keyboard
	// geometry: black keys sit in the gap between two naturals except B–C
	// and E–F, which have no gap (a semitone apart with nothing between
	// them — the same asymmetry visible on the pitch line above). Each key
	// fades in on its own, driven entirely by props, no internal beat
	// logic — the section owns all timing.
	//
	// `octaves` repeats the same 12-key pattern side by side. Every copy of
	// a given note (every A, every A#, ...) shares one opacity from `keys`
	// — a deliberate callback to octave-equivalence: they're the same note
	// repeated, not new information, so they should always fade in and out
	// together, never independently.
	const OCTAVE_WIDTH = 700;
	const BASE_HEIGHT = 160;
	const WHITE_COUNT = 7;
	const WHITE_WIDTH = OCTAVE_WIDTH / WHITE_COUNT;
	const BLACK_WIDTH = WHITE_WIDTH * 0.58;
	const BLACK_HEIGHT_FRACTION = 0.62;

	// Natural index (0..6, A..G) each black key sits after — centered on
	// the boundary with the next natural. The last black key in each
	// octave (G#) centers on the G/A boundary where the next octave's A
	// begins, so at the end of the keyboard it crops at the edge exactly
	// like a real keyboard does; between repeated octaves it simply
	// continues into the next octave's A key, no crop.
	// `flat` is the same physical key's other name — one semitone below the
	// letter above it, rather than one above the letter below. Both names
	// point at the identical key; there's no separate geometry for it.
	const BLACK_KEYS = [
		{ name: 'A#', flat: 'Bb', afterWhite: 0 },
		{ name: 'C#', flat: 'Db', afterWhite: 2 },
		{ name: 'D#', flat: 'Eb', afterWhite: 3 },
		{ name: 'F#', flat: 'Gb', afterWhite: 5 },
		{ name: 'G#', flat: 'Ab', afterWhite: 6 }
	];
	const WHITE_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

	let {
		keys = [],
		octaves = 1,
		heightScale = 1,
		octaveNumberBase,
		octaveNumberOpacity = 0,
		flatsOpacity = 0,
		steps = [],
		playingSemitone = -1
	}: {
		// `emphasis` marks a key as belonging to the current selection
		// ('member') or as the note that selection is anchored on ('root').
		// An optional semitone offset limits emphasis to one physical key;
		// otherwise it repeats by note name across octaves.
		keys?: PianoKey[];
		octaves?: number;
		heightScale?: number;
		// The octave number of the leftmost copy (copy 0) — e.g. 3 for a
		// keyboard starting at A3. Each later copy is one higher, and every
		// key within a copy shares its copy's number (this keyboard's
		// octaves run A-to-A, not the standard C-to-C, so a note's number
		// only changes where the copies themselves change — right at A).
		octaveNumberBase?: number;
		octaveNumberOpacity?: number;
		// Fades in each black key's flat name alongside its sharp name —
		// same key, two labels, stacked rather than replacing one another.
		flatsOpacity?: number;
		// Brackets under the keyboard spanning one key to another, addressed
		// by absolute semitone offset from the leftmost key (A) rather than
		// by note name: a run of steps can cross octave boundaries, revisit
		// the same names, and land on black keys as well as white ones.
		steps?: { fromSemitone: number; toSemitone: number; label: string }[];
		// The one key currently sounding, addressed the same way `steps` is —
		// by absolute semitone offset from the leftmost key. Only the single
		// key actually playing should light up.
		playingSemitone?: number;
	} = $props();

	let width = $derived(OCTAVE_WIDTH * octaves);
	// Keys elongate without widening: real keyboards don't get taller keys
	// as they grow, but stretching them here is what sells the piano as the
	// pitch line's own tick marks, grown into physical objects, rather than
	// a keyboard that happens to share the page with it.
	let HEIGHT = $derived(BASE_HEIGHT * heightScale);
	let BLACK_HEIGHT = $derived(HEIGHT * BLACK_HEIGHT_FRACTION);
	// Round up, not to nearest: drawing one octave beyond `width` and letting
	// the viewBox crop it is what makes a fractional `octaves` look like a
	// keyboard scrolling into view mid-key, the same way it crops at the
	// single-octave edge. Rounding to nearest would instead pop a whole
	// octave in/out and could size the loop a key short of `width`, chopping
	// the last key's rect off before its own right edge.
	let octaveCount = $derived(Math.ceil(octaves));

	function opacityFor(name: string) {
		return keys.find((k) => k.name === name)?.opacity ?? 0;
	}

	function emphasisFor(name: string, semitone: number) {
		return keys.find((k) => k.name === name && (k.semitone === undefined || k.semitone === semitone))?.emphasis;
	}

	// Semitone offset from A (0-based, within one octave) for each white and
	// black key, in the same order as WHITE_NAMES/BLACK_KEYS — lets a specific
	// rendered copy compare itself against `playingSemitone` without going
	// through SEMITONE_POSITIONS' name lookup.
	const WHITE_SEMITONES = [0, 2, 3, 5, 7, 8, 10];
	const BLACK_SEMITONES = [1, 4, 6, 9, 11];

	// Where each of the twelve semitones above A sits horizontally: white keys
	// at their own centre, black keys centred on the boundary between the two
	// naturals they sit between (the same x the black rects are drawn from).
	const SEMITONE_POSITIONS: { white?: number; black?: number }[] = [
		{ white: 0 }, // A
		{ black: 0 }, // A#
		{ white: 1 }, // B
		{ white: 2 }, // C
		{ black: 2 }, // C#
		{ white: 3 }, // D
		{ black: 3 }, // D#
		{ white: 4 }, // E
		{ white: 5 }, // F
		{ black: 5 }, // F#
		{ white: 6 }, // G
		{ black: 6 } // G#
	];

	function xForSemitone(semitone: number) {
		const octave = Math.floor(semitone / 12);
		const pos = SEMITONE_POSITIONS[((semitone % 12) + 12) % 12];
		const local =
			pos.white !== undefined
				? pos.white * WHITE_WIDTH + WHITE_WIDTH / 2
				: (pos.black! + 1) * WHITE_WIDTH;
		return octave * OCTAVE_WIDTH + local;
	}

	// Extra room below the keys for the step brackets, added to the viewBox
	// only when there are steps to draw so the keyboard keeps its own
	// proportions everywhere else.
	const STEP_BAND = 92;
	let stepBand = $derived(steps.length > 0 ? STEP_BAND : 0);
	let viewHeight = $derived(HEIGHT + stepBand);
</script>

<svg
	class="keyboard"
	viewBox="0 0 {width} {viewHeight}"
	preserveAspectRatio="xMidYMid meet"
	role="img"
	aria-label="{octaveCount} octave{octaveCount === 1 ? '' : 's'} of a piano keyboard"
>
	{#each Array(octaveCount) as _, o (o)}
		{@const octaveX = o * OCTAVE_WIDTH}
		{@const octaveNumber = octaveNumberBase !== undefined ? octaveNumberBase + o : undefined}
		{#each WHITE_NAMES as name, i (name)}
			{@const opacity = opacityFor(name)}
			{@const emphasis = emphasisFor(name, o * 12 + WHITE_SEMITONES[i])}
			{@const playing = o * 12 + WHITE_SEMITONES[i] === playingSemitone}
			<g style="opacity: {opacity}">
				<rect
					x={octaveX + i * WHITE_WIDTH}
					y="0"
					width={WHITE_WIDTH}
					height={HEIGHT}
					fill={playing
						? 'var(--color-accent)'
						: emphasis === 'root'
							? 'color-mix(in srgb, var(--color-accent) 55%, var(--color-bg))'
							: emphasis === 'member'
								? 'color-mix(in srgb, var(--color-accent) 32%, var(--color-bg))'
								: 'var(--color-bg)'}
					stroke="var(--color-text-muted)"
					stroke-width="2"
				/>
				<text
					x={octaveX + i * WHITE_WIDTH + WHITE_WIDTH / 2}
					y={HEIGHT - 18}
					text-anchor="middle"
					class="key-label white-label"
					style={playing ? 'fill: var(--color-bg)' : ''}
				>
					{name}{#if octaveNumber !== undefined}<tspan
							class="octave-number"
							style="opacity: {octaveNumberOpacity}">{octaveNumber}</tspan
						>{/if}
				</text>
			</g>
		{/each}
	{/each}

	{#each Array(octaveCount) as _, o (o)}
		{@const octaveX = o * OCTAVE_WIDTH}
		{@const octaveNumber = octaveNumberBase !== undefined ? octaveNumberBase + o : undefined}
		{#each BLACK_KEYS as { name, flat, afterWhite }, bi (name)}
			{@const opacity = opacityFor(name)}
			{@const x = octaveX + (afterWhite + 1) * WHITE_WIDTH - BLACK_WIDTH / 2}
			<!-- The flat name sits below the sharp name, in its own row, rather
			     than replacing it — both are always true names for this key, so
			     neither should read as the "corrected" one. -->
			{@const sharpY = flatsOpacity > 0 ? BLACK_HEIGHT - 14 - 16 : BLACK_HEIGHT - 14}
			{@const emphasis = emphasisFor(name, o * 12 + BLACK_SEMITONES[bi])}
			{@const playing = o * 12 + BLACK_SEMITONES[bi] === playingSemitone}
			<g style="opacity: {opacity}">
				<rect
					x={x}
					y="0"
					width={BLACK_WIDTH}
					height={BLACK_HEIGHT}
					fill={playing
						? 'var(--color-accent)'
						: emphasis === 'root'
							? 'color-mix(in srgb, var(--color-accent) 80%, var(--color-text))'
							: emphasis === 'member'
								? 'color-mix(in srgb, var(--color-accent) 62%, var(--color-text))'
								: 'var(--color-text)'}
				/>
				<text
					x={x + BLACK_WIDTH / 2}
					y={sharpY}
					text-anchor="middle"
					class="key-label black-label"
				>
					{name}{#if octaveNumber !== undefined}<tspan
							class="octave-number black-octave-number"
							style="opacity: {octaveNumberOpacity}">{octaveNumber}</tspan
						>{/if}
				</text>
				{#if flatsOpacity > 0}
					<text
						x={x + BLACK_WIDTH / 2}
						y={sharpY + 22}
						text-anchor="middle"
						class="key-label black-label flat-label"
						style="opacity: {flatsOpacity}"
					>
						{flat}{#if octaveNumber !== undefined}<tspan
								class="octave-number black-octave-number"
								style="opacity: {octaveNumberOpacity}">{octaveNumber}</tspan
							>{/if}
					</text>
				{/if}
			</g>
		{/each}
	{/each}

	<!-- The sounding key's outline, re-drawn after every key so it can't be
	     half-covered by whichever neighbour happens to paint next. Without
	     this the playing note and the tonic are the same accent fill and
	     become indistinguishable the moment the walk lands on the tonic. -->
	{#each Array(octaveCount) as _, o (o)}
		{@const octaveX = o * OCTAVE_WIDTH}
		{#each WHITE_NAMES as name, i (name)}
			{#if o * 12 + WHITE_SEMITONES[i] === playingSemitone}
				<rect
					x={octaveX + i * WHITE_WIDTH}
					y="0"
					width={WHITE_WIDTH}
					height={HEIGHT}
					fill="none"
					stroke="var(--color-text)"
					stroke-width="6"
					style="opacity: {opacityFor(name)}"
				/>
			{/if}
		{/each}
		{#each BLACK_KEYS as { name, afterWhite }, bi (name)}
			{#if o * 12 + BLACK_SEMITONES[bi] === playingSemitone}
				<rect
					x={octaveX + (afterWhite + 1) * WHITE_WIDTH - BLACK_WIDTH / 2}
					y="0"
					width={BLACK_WIDTH}
					height={BLACK_HEIGHT}
					fill="none"
					stroke="var(--color-text)"
					stroke-width="6"
					style="opacity: {opacityFor(name)}"
				/>
			{/if}
		{/each}
	{/each}

	<!-- Step brackets: the distance from each selected key to the next, named
	     as a tone or a semitone. Drawn under the keys so a scale reads as a
	     rhythm of wide and narrow gaps rather than a list of note names. -->
	{#each steps as step (step.fromSemitone + '-' + step.toSemitone)}
		{@const x1 = xForSemitone(step.fromSemitone)}
		{@const x2 = xForSemitone(step.toSemitone)}
		{@const barY = HEIGHT + 26}
		<g>
			<line x1={x1} y1={barY} x2={x2} y2={barY} stroke="var(--color-text-muted)" stroke-width="2" />
			<line x1={x1} y1={barY - 6} x2={x1} y2={barY + 6} stroke="var(--color-text-muted)" stroke-width="2" />
			<line x1={x2} y1={barY - 6} x2={x2} y2={barY + 6} stroke="var(--color-text-muted)" stroke-width="2" />
			<text x={(x1 + x2) / 2} y={barY + 30} text-anchor="middle" class="step-label">
				{step.label}
			</text>
		</g>
	{/each}
</svg>

<style>
	.keyboard {
		display: block;
		width: 100%;
		height: 100%;
	}

	.key-label {
		font-family: var(--font-sans);
		font-size: 32px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.white-label {
		fill: var(--color-text-muted);
	}

	.black-label {
		fill: var(--color-bg);
		font-size: 25px;
	}

	.flat-label {
		font-size: 18px;
		fill: var(--color-accent);
	}

	.octave-number {
		font-size: 0.7em;
		font-weight: 700;
		fill: var(--color-accent);
	}

	.black-octave-number {
		fill: var(--color-bg);
	}

	.step-label {
		font-family: var(--font-sans);
		font-size: 26px;
		font-weight: 600;
		fill: var(--color-text-muted);
	}
</style>
