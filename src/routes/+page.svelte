<script lang="ts">
	import Welcome from '$lib/sections/Welcome.svelte';
	import SoundIsAWave from '$lib/sections/SoundIsAWave.svelte';
	import HiddenNotes from '$lib/sections/HiddenNotes.svelte';
	import PitchSpace from '$lib/sections/PitchSpace.svelte';
	import Scales from '$lib/sections/Scales.svelte';
	import ScaleExplorer from '$lib/sections/ScaleExplorer.svelte';
	import Wave from '$lib/comps/Wave.svelte';
	import PianoKeys from '$lib/comps/PianoKeys.svelte';
	import { soundWaveState } from '$lib/soundWaveState.svelte';
	import { pianoHandoffState, type PianoSnapshot } from '$lib/pianoHandoffState.svelte';

	let welcomeRef: HTMLElement | null = $state(null);
	let welcomeSlotRef: HTMLElement | null = $state(null);
	let soundSectionRef: HTMLElement | null = $state(null);
	let soundSlotRef: HTMLElement | null = $state(null);

	let progress = $state(0);
	let rect = $state({ left: 0, top: 0, width: 0, height: 0 });

	function lerp(a: number, b: number, mix: number) {
		return a + (b - a) * mix;
	}

	function update() {
		if (!welcomeRef || !welcomeSlotRef || !soundSectionRef || !soundSlotRef) return;

		const welcomeBox = welcomeRef.getBoundingClientRect();
		const soundBox = soundSectionRef.getBoundingClientRect();

		// Transition spans from "Welcome centered in viewport" to "SoundIsAWave centered in viewport".
		const viewportMid = window.innerHeight / 2;
		const welcomeMid = welcomeBox.top + welcomeBox.height / 2;
		const soundMid = soundBox.top + soundBox.height / 2;

		const span = welcomeMid - soundMid;
		const raw = span === 0 ? 0 : (welcomeMid - viewportMid) / span;
		progress = Math.min(1, Math.max(0, raw));

		const from = welcomeSlotRef.getBoundingClientRect();
		const to = soundSlotRef.getBoundingClientRect();

		rect = {
			left: lerp(from.left, to.left, progress),
			top: lerp(from.top, to.top, progress),
			width: lerp(from.width, to.width, progress),
			height: lerp(from.height, to.height, progress)
		};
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

	// One shared PianoKeys instance carries across PitchSpace, Scales, and
	// ScaleExplorer, at one constant screen position and size — it never
	// travels or resizes. Each section publishes its own current props into
	// pianoHandoffState (see that file); this only reads which section is
	// nearest the viewport centre to decide overall opacity (crossfading
	// in/out as you scroll past a piano-less stretch) and whose content
	// (keys/steps/labels) to show. Position and size are fixed CSS, not
	// computed here at all.
	//
	// Because it never moves, the sections are what have to get out of its
	// way: each one leaves the middle band of its own layout empty (the
	// --piano-* tokens in global.css size that gap) and lays its visuals and
	// captions out above and below. The slot refs below are read only for
	// the weighting; the keyboard is not positioned over them.
	let pitchSpaceSlotRef: HTMLElement | null = $state(null);
	let scalesSlotRef: HTMLElement | null = $state(null);
	let explorerSlotRef: HTMLElement | null = $state(null);
	let explorerSectionRef: HTMLElement | null = $state(null);

	type SlotEntry = { el: HTMLElement | null; snapshot: () => PianoSnapshot };

	let pianoSnapshot: PianoSnapshot = $state({
		keys: [],
		octaves: 3,
		heightScale: 2.4,
		octaveNumberBase: undefined,
		octaveNumberOpacity: 0,
		flatsOpacity: 0,
		steps: [],
		playingSemitone: -1,
		opacity: 0
	});

	// How close a slot's own vertical centre is to the viewport's vertical
	// centre, tapering to 0 a full viewport-height away — used purely as a
	// presence/crossfade signal (which section is "here" right now), never
	// to move the piano itself.
	function slotWeight(el: HTMLElement | null) {
		if (!el) return 0;
		const r = el.getBoundingClientRect();
		if (r.width === 0 && r.height === 0) return 0;
		const center = r.top + r.height / 2;
		const viewportCenter = window.innerHeight / 2;
		const dist = Math.abs(center - viewportCenter);
		return Math.max(0, 1 - dist / window.innerHeight);
	}

	function updatePiano() {
		const slots: SlotEntry[] = [
			{ el: pitchSpaceSlotRef, snapshot: () => pianoHandoffState.pitchSpace },
			{ el: scalesSlotRef, snapshot: () => pianoHandoffState.scales },
			{ el: explorerSlotRef, snapshot: () => pianoHandoffState.explorer }
		];

		const weighted = slots.map((s) => ({ ...s, weight: slotWeight(s.el) })).filter((s) => s.weight > 0);

		if (weighted.length === 0) {
			// Fine-grained property write, not `{ ...pianoSnapshot, opacity: 0 }` —
			// spreading pianoSnapshot here would read the very $state this effect
			// also writes, inside the same effect run, which self-triggers forever
			// (a fresh object every time always looks "changed") and throws
			// effect_update_depth_exceeded, aborting hydration for the whole page.
			pianoSnapshot.opacity = 0;
			return;
		}

		const totalWeight = weighted.reduce((sum, s) => sum + s.weight, 0);
		let opacity = 0;
		for (const s of weighted) {
			opacity += s.snapshot().opacity * (s.weight / totalWeight);
		}

		// Discrete content (which notes are coloured how, step brackets,
		// octave-number base, the sounding key) snaps to whichever section
		// currently carries the most weight — only colouring/labels change
		// at that instant, the same kind of swap every caption in this app
		// already does against a visual that doesn't itself move.
		const leader = weighted.reduce((a, b) => (b.weight > a.weight ? b : a));
		const leaderSnap = leader.snapshot();

		pianoSnapshot = { ...leaderSnap, opacity };
	}

	$effect(() => {
		function tick() {
			updatePiano();
		}
		tick();
		window.addEventListener('scroll', tick, { passive: true });
		window.addEventListener('resize', tick);
		return () => {
			window.removeEventListener('scroll', tick);
			window.removeEventListener('resize', tick);
		};
	});

	// Re-run the piano update whenever any section publishes a new snapshot
	// (its own scroll-driven props changed) even if the page itself hasn't
	// scrolled — e.g. ScaleExplorer's playingSemitone changes on a timer,
	// not on scroll.
	$effect(() => {
		void pianoHandoffState.pitchSpace;
		void pianoHandoffState.scales;
		void pianoHandoffState.explorer;
		updatePiano();
	});
</script>

<div
	class="wave-layer"
	style="left: {rect.left}px; top: {rect.top}px; width: {rect.width}px; height: {rect.height}px;"
>
	<Wave {progress} frequency={soundWaveState.frequency} />
</div>

<div class="piano-layer" style="opacity: {pianoSnapshot.opacity}">
	<PianoKeys
		keys={pianoSnapshot.keys}
		octaves={pianoSnapshot.octaves}
		heightScale={pianoSnapshot.heightScale}
		octaveNumberBase={pianoSnapshot.octaveNumberBase}
		octaveNumberOpacity={pianoSnapshot.octaveNumberOpacity}
		flatsOpacity={pianoSnapshot.flatsOpacity}
		steps={pianoSnapshot.steps}
		playingSemitone={pianoSnapshot.playingSemitone}
	/>
</div>

<Welcome bind:sectionRef={welcomeRef} bind:waveSlotRef={welcomeSlotRef} />
<SoundIsAWave bind:sectionRef={soundSectionRef} bind:waveSlotRef={soundSlotRef} />
<HiddenNotes />
<PitchSpace bind:pianoSlotRef={pitchSpaceSlotRef} />
<Scales bind:pianoSlotRef={scalesSlotRef} />
<ScaleExplorer bind:sectionRef={explorerSectionRef} bind:pianoSlotRef={explorerSlotRef} />

<style>
	.wave-layer {
		position: fixed;
		pointer-events: none;
		z-index: 0;
	}

	.piano-layer {
		/* Dead centre of the viewport, at the size every section reserves for
		   it — the --piano-* tokens are the contract between this layer and
		   the empty slot each section leaves in its own layout. PianoKeys
		   scales its SVG to fit (preserveAspectRatio="meet"), so whatever it
		   is drawing stays inside this box and can never spill onto the text
		   above or below it. */
		position: fixed;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -50%);
		width: var(--piano-width);
		height: var(--piano-height);
		pointer-events: none;
		z-index: 0;
	}
</style>
