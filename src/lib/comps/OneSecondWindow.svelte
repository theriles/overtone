<script lang="ts">
	// A fixed window of exactly one second of the sound, x-axis = time.
	// Unlike the big wave (x-axis = space), this directly shows every cycle
	// of the current frequency sharing the same one-second span.
	const W = 1000;
	const H = 180;
	const WAVE_MID = 62;
	const AMPLITUDE = 46;
	const RULER_Y = 148;

	let { frequency }: { frequency: number } = $props();

	let freq = $derived(Math.round(frequency));
	let cycleWidth = $derived(W / frequency);

	let path = $derived.by(() => {
		const points = Math.max(24, Math.ceil(frequency * 16));
		let d = '';
		for (let i = 0; i <= points; i++) {
			const t = i / points;
			const x = t * W;
			const y = WAVE_MID - AMPLITUDE * Math.sin(2 * Math.PI * frequency * t);
			d += (i === 0 ? 'M ' : ' L ') + x.toFixed(1) + ' ' + y.toFixed(1);
		}
		return d;
	});
</script>

<svg class="window" viewBox="0 0 {W} {H}" role="img" aria-label="One second of this sound">
	<path d={path} fill="none" stroke="var(--color-accent)" stroke-width="2.5" />

	<!-- Ruler for the fixed one-second span. -->
	<line x1="0" y1={RULER_Y} x2={W} y2={RULER_Y} stroke="var(--color-border)" stroke-width="2" />
	<line x1="1" y1={RULER_Y - 8} x2="1" y2={RULER_Y + 8} stroke="var(--color-text-muted)" stroke-width="2" />
	<line
		x1={W - 1}
		y1={RULER_Y - 8}
		x2={W - 1}
		y2={RULER_Y + 8}
		stroke="var(--color-text-muted)"
		stroke-width="2"
	/>

	{#if frequency <= 30}
		<!-- Highlight the width one single cycle gets inside the second. -->
		<line
			x1="0"
			y1={RULER_Y}
			x2={cycleWidth}
			y2={RULER_Y}
			stroke="var(--color-accent)"
			stroke-width="4"
		/>
		<text x={Math.max(cycleWidth / 2, 60)} y={WAVE_MID + AMPLITUDE + 24} text-anchor="middle" class="label"
			>one cycle</text
		>
	{/if}

	<text x={W / 2} y={H - 6} text-anchor="middle" class="label"
		>one second. {freq} {freq === 1 ? 'cycle' : 'cycles'}</text
	>
</svg>

<style>
	.window {
		display: block;
		width: 100%;
	}

	.label {
		font-family: var(--font-sans);
		font-size: 22px;
		fill: var(--color-text-muted);
	}
</style>
