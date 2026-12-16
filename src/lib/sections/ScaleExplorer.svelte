<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Melody } from '$lib/audio';
	import { pianoHandoffState, type PianoKey } from '$lib/pianoHandoffState.svelte';

	let {
		sectionRef = $bindable(null),
		pianoSlotRef = $bindable(null)
	}: { sectionRef?: HTMLElement | null; pianoSlotRef?: HTMLElement | null } = $props();

	// Concrete, recognisable examples rather than every tonic × scale
	// combination. Most of those combinations are musically meaningless, and a
	// grid of dials teaches nothing; a short list of shapes you can actually
	// place by ear makes the real point, which is that the same twelve notes
	// support wildly different music depending on which shape you walk.
	//
	// Each entry is only an interval pattern and a starting note. Nothing else
	// distinguishes them — that is the whole argument of the section.
	const A3 = 220;
	const NOTE_NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];

	const EXAMPLES = [
		{
			label: 'Western pop',
			tonic: 'C',
			steps: [2, 2, 1, 2, 2, 2, 1],
			note: 'The major scale. Seven notes, the default of European classical and most pop since.'
		},
		{
			label: 'Blues',
			tonic: 'A',
			steps: [3, 2, 1, 1, 3, 2],
			note: 'Six notes. The two semitones in the middle are the "blue" notes you bend into.'
		},
		{
			label: 'Arabic (Hijaz)',
			tonic: 'D',
			steps: [1, 3, 1, 2, 1, 2, 2],
			note: 'A semitone followed by a three-semitone leap. The basis of maqam Hijaz, heard across the Arab world and in flamenco.'
		},
		{
			label: 'Andalusian',
			tonic: 'E',
			steps: [1, 2, 2, 2, 1, 2, 2],
			note: 'The Phrygian shape behind flamenco and much North African and Spanish folk music.'
		},
		{
			label: 'Chinese (gōng)',
			tonic: 'C',
			steps: [2, 2, 3, 2, 3],
			note: 'Five notes, no semitones at all. The gōng mode of the Chinese pentatonic system.'
		},
		{
			label: 'Japanese (hirajōshi)',
			tonic: 'A',
			steps: [2, 1, 4, 1, 4],
			note: 'Five notes with two very wide leaps, associated with koto tuning.'
		},
		{
			label: 'Egyptian',
			tonic: 'D',
			steps: [2, 3, 2, 3, 2],
			note: 'A five-note suspended shape, common in Egyptian and wider Middle Eastern folk melody.'
		},
		{
			label: 'Whole tone',
			tonic: 'C',
			steps: [2, 2, 2, 2, 2, 2],
			note: 'Every step identical, so nothing pulls anywhere. Debussy used it for exactly that weightless feeling.'
		}
	];

	// The same sticky-stage arrival the scrollytelling sections use, for one
	// reason: the keyboard is a fixed layer that doesn't travel with its
	// section, so this section's copy has to fade in once the stage has
	// locked rather than slide up across the keys to reach its place. The
	// wrapper is only half again as tall as the stage — just enough scroll to
	// arrive in, then hold.
	let wrapperEl: HTMLElement | null = $state(null);
	let scrollProgress = $state(0);
	const wrapperHeight = 150;

	function smoothstep(x: number) {
		const t = Math.min(1, Math.max(0, x));
		return t * t * (3 - 2 * t);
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

	let copyOpacity = $derived(smoothstep(scrollProgress / 0.5));

	let selected = $state(EXAMPLES[0].label);
	let playing = $state(false);
	let loading = $state(false);
	let playbackError = $state('');
	let playbackId = 0;
	// Index into `roundTrip`, not into the scale: the descent passes through
	// the same pitch classes again, so only the position in the walk says
	// which key is sounding.
	let playIndex = $state(-1);
	const melody = new Melody();
	onDestroy(() => {
		playbackId++;
		melody.dispose();
	});

	let example = $derived(EXAMPLES.find((e) => e.label === selected) ?? EXAMPLES[0]);

	let semitones = $derived.by(() => {
		const start = NOTE_NAMES.indexOf(example.tonic);
		const out = [start];
		let s = start;
		for (const step of example.steps) {
			s += step;
			out.push(s);
		}
		return out;
	});

	let noteNames = $derived(semitones.map((s) => NOTE_NAMES[s % 12]));

	// Up and back down — do re mi fa sol la si do si la sol fa mi re do. Hearing
	// the scale reversed is what makes it register as a shape rather than a list:
	// the same steps in the other direction still sound like the same scale.
	// `slice(0, -1)` drops the repeated top note so it sounds once at the turn,
	// and `.reverse()` on that slice would mutate `semitones` itself, hence the
	// copy.
	let roundTrip = $derived([...semitones, ...semitones.slice(0, -1).reverse()]);
	let playingSemitone = $derived(playIndex >= 0 ? roundTrip[playIndex] : -1);

	function stepLabel(semis: number) {
		if (semis === 1) return 'S';
		if (semis === 2) return 'T';
		const tones = Math.floor(semis / 2);
		const rest = semis % 2;
		return [...Array(tones).fill('T'), ...(rest ? ['S'] : [])].join('+');
	}

	let steps = $derived(
		example.steps.map((semis, i) => ({
			fromSemitone: semitones[i],
			toSemitone: semitones[i + 1],
			label: stepLabel(semis)
		}))
	);

	// Colour only the physical keys in this scale's actual playback range,
	// including the closing tonic. Other octaves stay neutral.
	let pianoKeys: PianoKey[] = $derived(
		Array.from({ length: 36 }, (_, semitone) => ({
			name: NOTE_NAMES[semitone % 12],
			semitone,
			opacity: 1,
			emphasis: semitones.includes(semitone)
				? semitone === semitones[0] || semitone === semitones[semitones.length - 1]
					? 'root'
					: 'member'
				: undefined
		}))
	);

	async function play() {
		if (playing) {
			stopPlayback();
			return;
		}
		const id = ++playbackId;
		playing = true;
		loading = true;
		playbackError = '';
		try {
			await melody.play(
				roundTrip.map((s) => A3 * 2 ** (s / 12)),
				() => {
					playing = false;
					playIndex = -1;
				},
				(i) => { playIndex = i; }
			);
		} catch {
			if (id === playbackId) {
				stopPlayback();
				playbackError = 'The piano could not load. Please try again.';
			}
		} finally {
			if (id === playbackId) loading = false;
		}
	}

	function stopPlayback() {
		playbackId++;
		melody.stop();
		playing = false;
		loading = false;
		playIndex = -1;
	}

	function select(label: string) {
		stopPlayback();
		selected = label;
	}

	// Same shared-piano handoff as PitchSpace and Scales — this section is
	// a normal flow section rather than a sticky-scrollytelling one, so it's
	// "active" for as long as its slot is the nearest one to the viewport;
	// +page.svelte decides that the same way it already does for the Wave
	// crossfade between Welcome and SoundIsAWave.
	$effect(() => {
		pianoHandoffState.setExplorer({
			keys: pianoKeys,
			// Same fixed shape as PitchSpace's ending and Scales — the
			// shared piano only ever moves and recolours, never resizes.
			octaves: 3,
			heightScale: 2.4,
			octaveNumberBase: undefined,
			octaveNumberOpacity: 0,
			flatsOpacity: 0,
			steps,
			playingSemitone,
			opacity: 1
		});
	});
</script>

<div class="wrapper" bind:this={wrapperEl} style="height: {wrapperHeight}vh">
	<section class="explorer" bind:this={sectionRef}>
		<div class="head" style="opacity: {copyOpacity}">
			<h2>Every scale is a shape</h2>
		</div>

		<!-- Empty slot: the real keyboard is the shared instance in +page.svelte,
		     a fixed layer pinned to the middle of the viewport. This box holds
		     that same band open here, so nothing else is laid out underneath
		     it. -->
		<div bind:this={pianoSlotRef} class="keyboard-box" aria-hidden="true"></div>

		<!-- Everything that isn't the keyboard lives below the band. -->
		<!-- Not interactive until it is actually visible: while the section is
	     still sliding into place its copy is faded out, and invisible chips
	     shouldn't take clicks. -->
	<div
		class="below"
		style="opacity: {copyOpacity}; pointer-events: {copyOpacity > 0.5 ? 'auto' : 'none'}"
	>
			<!-- The lit name tracks position in the walk, so on the way back down the
			     highlight retraces the list right-to-left. -->
			<p class="generated">
				{#each noteNames as name, i}{@const lit =
						playIndex >= 0 &&
						(playIndex === i || playIndex === roundTrip.length - 1 - i)}<span
						class="gen-note"
						class:tonic={i === 0}
						class:lit
						>{name}</span
					>{#if i < noteNames.length - 1}<span class="gen-sep">·</span>{/if}{/each}
			</p>

			<div class="chips">
				{#each EXAMPLES as option}
					<button
						class="chip"
						class:active={selected === option.label}
						onclick={() => select(option.label)}
					>
						{option.label}
					</button>
				{/each}
			</div>

			<p class="status">
				<strong>{noteNames.length - 1} notes</strong>, stepping
				<strong>{example.steps.map(stepLabel).join(' ')}</strong> from {example.tonic}
			</p>

			<button class="play" onclick={play}>{loading ? 'Loading piano… (cancel)' : playing ? 'Stop' : 'Hear it, up and back'}</button>
			{#if playbackError}<p class="status" role="alert">{playbackError}</p>{/if}
			<a class="piano-credit" href="https://github.com/Tonejs/audio/tree/master/salamander" target="_blank" rel="noreferrer">Piano samples: Alexander Holm · CC BY 3.0</a>
		</div>
	</section>
</div>

<style>
	.piano-credit {
		font-size: 0.7rem;
		color: var(--color-text-muted);
	}

	.wrapper {
		position: relative;
	}

	.explorer {
		/* Sticky, and an exact viewport height rather than a minimum: the
		   keyboard is a fixed layer pinned to the middle of the screen, so
		   this section's own middle row has to land there too, and a section
		   that slid past or grew taller than the viewport would carry that
		   row off the centre line as you scroll. */
		position: sticky;
		top: 0;
		height: 100svh;
		display: grid;
		/* Middle row left empty for the keyboard; equal 1fr rows above and
		   below are what centre it. */
		grid-template-rows: minmax(0, 1fr) auto minmax(0, 1fr);
		justify-items: center;
		gap: var(--space-2);
		padding: var(--space-4);
		overflow: hidden;
	}

	.head {
		grid-row: 1;
		align-self: end;
	}

	.below {
		grid-row: 3;
		align-self: start;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
	}

	.head {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
	}

	h2 {
		font-size: clamp(1.7rem, 3.4vw, 2.4rem);
		margin: 0;
	}

	.keyboard-box {
		/* Exactly the band the fixed keyboard occupies — sized from the same
		   tokens it is, so the two can't drift apart. */
		grid-row: 2;
		width: var(--piano-width);
		height: var(--piano-height);
	}

	.generated {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: baseline;
		gap: 0.4rem;
		font-family: var(--font-sans);
		font-size: 1.2rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-muted);
	}

	.gen-note {
		transition:
			color 90ms linear,
			transform 90ms ease-out;
	}

	.gen-note.tonic {
		color: var(--color-accent);
		font-weight: 700;
	}

	/* The tonic is already accent-coloured, so colour alone can't show it
	   sounding. Scale is what separates lit from unlit in both cases. */
	.gen-note.lit {
		color: var(--color-accent);
		font-weight: 700;
		display: inline-block;
		transform: scale(1.35);
	}

	.gen-sep {
		opacity: 0.4;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 0.4rem;
		max-width: 52rem;
	}

	.chip {
		font-family: var(--font-sans);
		font-size: 0.9rem;
		padding: 0.45rem 0.85rem;
		border-radius: 999px;
		border: 1px solid var(--color-border);
		background: var(--color-bg);
		color: var(--color-text-muted);
		cursor: pointer;
		white-space: nowrap;
	}

	.chip:hover {
		border-color: var(--color-accent);
		color: var(--color-accent);
	}

	.chip.active {
		border-color: var(--color-accent);
		color: var(--color-accent);
		background: color-mix(in srgb, var(--color-accent) 12%, transparent);
		font-weight: 600;
	}

	.status {
		max-width: 62ch;
		font-size: 0.98rem;
		color: var(--color-text-muted);
		text-align: center;
		margin: 0;
	}

	.status strong {
		color: var(--color-text);
		font-weight: 600;
	}

	.play {
		font-family: var(--font-sans);
		font-size: 1rem;
		padding: 0.6rem 1.2rem;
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
