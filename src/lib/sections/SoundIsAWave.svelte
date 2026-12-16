<script lang="ts">
	import OneSecondWindow from '$lib/comps/OneSecondWindow.svelte';
	import { Tone } from '$lib/audio';
	import { soundWaveState } from '$lib/soundWaveState.svelte';

	let {
		sectionRef = $bindable(null),
		waveSlotRef = $bindable(null)
	}: { sectionRef?: HTMLElement | null; waveSlotRef?: HTMLElement | null } = $props();

	// Logarithmic slider: equal drag distance = equal pitch change, and the
	// countable low end (1–20 Hz) gets real room instead of being crammed into a sliver.
	const MIN_FREQ = 1;
	const MAX_FREQ = 200;
	const RATIO = MAX_FREQ / MIN_FREQ;

	let sliderPos = $state(0);

	$effect(() => {
		soundWaveState.frequency = MIN_FREQ * Math.pow(RATIO, sliderPos);
	});

	let freq = $derived(Math.round(soundWaveState.frequency));

	let playing = $state(false);
	const tone = new Tone();

	function toggle() {
		if (playing) {
			tone.stop();
		} else {
			tone.start(soundWaveState.frequency);
		}
		playing = !playing;
	}

	$effect(() => {
		if (playing) tone.setFrequency(soundWaveState.frequency);
	});
</script>

<section class="sound-wave" bind:this={sectionRef}>
	<h2>A sound is a wave</h2>

	<div class="wave-spacer" bind:this={waveSlotRef} aria-hidden="true"></div>

	<div class="controls">
		<button class="play" onclick={toggle}>{playing ? 'Stop' : 'Play'}</button>
		<input
			type="range"
			min="0"
			max="1"
			step="0.001"
			bind:value={sliderPos}
			aria-label="Frequency in hertz"
		/>
		<span class="reading">{freq} Hz</span>
	</div>

	<div class="second-window">
		<OneSecondWindow frequency={soundWaveState.frequency} />
	</div>

	<p class="caption">
		{#if freq < 20}
			<span class="num">{freq}</span> {freq === 1 ? 'cycle' : 'cycles'} per second &mdash;
			<strong>too slow to hear</strong>
		{:else if freq < 60}
			<span class="num">{freq}</span> Hz &mdash; the rough, buzzing edge of hearing
		{:else}
			A <strong>clean note</strong>. Shorter wavelength, same fixed speed.
		{/if}
	</p>
</section>

<style>
	.sound-wave {
		position: relative;
		min-height: 100svh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: var(--space-3);
		padding: var(--space-4);
	}

	h2 {
		font-size: clamp(2rem, 5vw, 3rem);
	}

	.wave-spacer {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 100vw;
		height: 200px;
		transform: translate(-50%, -50%);
		pointer-events: none;
	}

	.controls {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-2);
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

	input[type='range'] {
		width: clamp(180px, 30vw, 320px);
		accent-color: var(--color-text);
	}

	.reading {
		font-variant-numeric: tabular-nums;
		color: var(--color-text-muted);
		min-width: 6ch;
		text-align: left;
	}

	.second-window {
		width: min(90%, 34rem);
		margin-top: var(--space-5);
	}

	.caption {
		max-width: 40ch;
		height: 7.5em;
		font-size: 0.95rem;
		color: var(--color-text-muted);
		margin: 0;
	}

	.caption strong {
		color: var(--color-text);
		font-weight: 600;
	}

	.caption .num {
		display: inline-block;
		min-width: 2ch;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
</style>
