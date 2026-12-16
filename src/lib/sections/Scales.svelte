<script lang="ts">
	import { fade } from 'svelte/transition';
	import { pianoHandoffState, type PianoKey } from '$lib/pianoHandoffState.svelte';

	let { pianoSlotRef = $bindable(null) }: { pianoSlotRef?: HTMLElement | null } = $props();

	// The previous section ended with twelve notes and no reason to prefer any
	// of them. This one turns that into an alphabet, and the order matters: the
	// scale comes first. A scale is a set of *relationships* between notes, and
	// those relationships are what carry the character. Only once you have a
	// shape does "where do I put it" become a real question — so the tonic
	// arrives second, as the anchor for a shape that already exists.
	const NOTE_NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];
	const MAJOR = [2, 2, 1, 2, 2, 2, 1];
	const PENTATONIC = [2, 2, 3, 2, 3];

	let wrapperEl: HTMLElement | null = $state(null);
	let scrollProgress = $state(0);

	const BEATS: Record<string, number[]> = {
		// The copy arrives after the stage has locked and leaves before it
		// releases. The keyboard is a fixed layer that stays put across both
		// boundaries, so text that slid in or out would travel across the keys
		// on its way; fading it instead leaves the keyboard as the one thing
		// that carries from PitchSpace, through this section, into the next.
		entry: [0, 0.025],
		unit: [0.03, 0.1],
		relations: [0.17, 0.25],
		recipe: [0.32, 0.4],
		build: [0.47, 0.63],
		tonic: [0.7, 0.78],
		size: [0.85, 0.94],
		exit: [0.97, 1]
	};

	const wrapperHeight = 760;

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

	let buildMix = $derived(beatProgress(BEATS.build));
	let copyOpacity = $derived(beatProgress(BEATS.entry) * (1 - beatProgress(BEATS.exit)));

	let stage = $derived.by(() => {
		if (scrollProgress < BEATS.relations[0]) return 0;
		if (scrollProgress < BEATS.recipe[0]) return 1;
		if (scrollProgress < BEATS.build[0]) return 2;
		if (scrollProgress < BEATS.tonic[0]) return 3;
		if (scrollProgress < BEATS.size[0]) return 4;
		return 5;
	});

	// The shape is fixed from the moment it's introduced; only its anchor moves
	// (A, then C) and later its size. That ordering is the argument: the same
	// relationships, re-pinned, are still the same scale.
	let tonicName = $derived(stage >= 4 ? 'C' : 'A');
	let scaleSteps = $derived(stage === 5 ? PENTATONIC : MAJOR);
	let scaleLabel = $derived(stage === 5 ? 'major pentatonic' : 'major');

	let semitones = $derived.by(() => {
		const start = NOTE_NAMES.indexOf(tonicName);
		const out = [start];
		let s = start;
		for (const step of scaleSteps) {
			s += step;
			out.push(s);
		}
		return out;
	});

	let noteNames = $derived(semitones.map((s) => NOTE_NAMES[s % 12]));

	// During the build beat the notes arrive one at a time, in the order the
	// recipe generates them: the animation is the explanation here.
	function revealFor(i: number) {
		if (scrollProgress >= BEATS.build[1]) return 1;
		if (scrollProgress < BEATS.build[0]) return 0;
		const slot = 1 / semitones.length;
		return smoothstep((buildMix - i * slot) / slot);
	}

	let revealed = $derived(semitones.map((_, i) => revealFor(i)));
	let members = $derived(new Set(semitones.filter((_, i) => revealed[i] > 0.5)));

	// Reveal membership only on the physical keys used by this scale,
	// matching the step brackets rather than repeating into other octaves.
	let pianoKeys: PianoKey[] = $derived(
		Array.from({ length: 36 }, (_, semitone) => ({
			name: NOTE_NAMES[semitone % 12],
			semitone,
			opacity: 1,
			emphasis: members.has(semitone)
				? stage >= 3 && (semitone === semitones[0] || semitone === semitones[semitones.length - 1])
					? 'root'
					: 'member'
				: undefined
		}))
	);

	function stepLabel(semis: number) {
		if (semis === 1) return 'S';
		if (semis === 2) return 'T';
		const tones = Math.floor(semis / 2);
		const rest = semis % 2;
		return [...Array(tones).fill('T'), ...(rest ? ['S'] : [])].join('+');
	}

	let steps = $derived(
		scaleSteps
			.map((semis, i) => ({
				fromSemitone: semitones[i],
				toSemitone: semitones[i + 1],
				label: stepLabel(semis),
				show: revealed[i + 1] > 0.5
			}))
			.filter((s) => s.show)
			.map(({ fromSemitone, toSemitone, label }) => ({ fromSemitone, toSemitone, label }))
	);

	// Publish this section's piano state to the shared handoff store, same
	// as PitchSpace does — this section is "active" for as long as its own
	// wrapper is the one in view, and +page.svelte reads whichever section
	// is active to drive the one shared keyboard.
	$effect(() => {
		pianoHandoffState.setScales({
			keys: pianoKeys,
			// Same shape PitchSpace grows into and ends on (3 octaves,
			// heightScale 2.4) — kept constant rather than resized down, so
			// the shared piano only ever moves and recolours between
			// sections, never resizes or distorts.
			octaves: 3,
			heightScale: 2.4,
			octaveNumberBase: undefined,
			octaveNumberOpacity: 0,
			flatsOpacity: 0,
			steps,
			playingSemitone: -1,
			opacity: 1
		});
	});
</script>

<div class="wrapper" bind:this={wrapperEl} style="height: {wrapperHeight}vh">
	<div class="stage">
		<div class="head" style="opacity: {copyOpacity}">
			<h2>What makes a scale a scale</h2>
		</div>

		<!-- Empty slot: the real keyboard is the shared instance in
		     +page.svelte, a fixed layer pinned to the middle of the viewport.
		     This box holds that same band open here, so nothing else is laid
		     out underneath it. -->
		<div bind:this={pianoSlotRef} class="keyboard-box" aria-hidden="true"></div>

		<!-- Everything that isn't the keyboard lives below the band. -->
		<div class="below" style="opacity: {copyOpacity}">
			<p class="generated" style="opacity: {buildMix}">
				{#each noteNames as name, i}<span
						class="gen-note"
						class:tonic={i === 0}
						style="opacity: {revealed[i]}">{name}</span
					>{#if i < noteNames.length - 1}<span class="gen-sep" style="opacity: {revealed[i + 1] * 0.4}"
							>·</span
						>{/if}{/each}
			</p>

			<div class="caption">
				<!-- Keyed on the stage so each caption is its own element: the one
				     leaving fades out and the next fades in just behind it, rather
				     than the text being swapped underneath the reader. -->
				{#key stage}
					<div class="copy" in:fade={{ duration: 220, delay: 160 }} out:fade={{ duration: 180 }}>
						{#if stage === 0}
						<p class="text">Twelve notes, then the same twelve again.</p>
					{:else if stage === 1}
						<p class="text">It's the <em>distances</em> between them.</p>
					{:else if stage === 2}
						<p class="text">A <strong>scale</strong>: <strong>T T S T T T S</strong></p>
					{:else if stage === 3}
						<p class="text">The <strong>tonic</strong>: where you start.</p>
					{:else if stage === 4}
						<p class="text">Same shape, new home: <strong>C {scaleLabel}</strong></p>
					{:else}
						<p class="text"><strong>Five</strong> notes, not seven.</p>
					{/if}
					</div>
				{/key}
			</div>
		</div>
	</div>
</div>

<style>
	.wrapper {
		position: relative;
	}

	.stage {
		position: sticky;
		top: 0;
		height: 100svh;
		display: grid;
		/* Three rows, the middle one left empty for the keyboard. The outer
		   two are equal 1fr, which is what pins that middle row to the
		   viewport's centre line — exactly where the shared piano is drawn. */
		grid-template-rows: minmax(0, 1fr) auto minmax(0, 1fr);
		justify-items: center;
		gap: var(--space-3);
		padding: var(--space-4);
		overflow: hidden;
	}

	.keyboard-box {
		/* Exactly the band the fixed keyboard occupies — sized from the same
		   tokens it is, so the two can't drift apart. */
		grid-row: 2;
		width: var(--piano-width);
		height: var(--piano-height);
	}

	.below {
		grid-row: 3;
		align-self: start;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-3);
	}

	.head {
		grid-row: 1;
		align-self: end;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
	}

	h2 {
		font-size: clamp(1.7rem, 3.4vw, 2.4rem);
		margin: 0;
	}

	.generated {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: center;
		gap: 0.4rem;
		font-family: var(--font-sans);
		font-size: 1.3rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-muted);
	}

	.gen-note.tonic {
		color: var(--color-accent);
		font-weight: 700;
	}

	.caption {
		display: grid;
		justify-items: center;
		min-height: 7rem;
	}

	/* Same single grid cell for every stage's copy, so the outgoing and
	   incoming captions overlap instead of stacking during the crossfade. */
	.copy {
		grid-area: 1 / 1;
		display: flex;
		flex-direction: column;
		align-items: center;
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

	.text em {
		color: var(--color-text);
		font-style: normal;
		font-weight: 600;
	}
</style>
