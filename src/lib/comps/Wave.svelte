<script lang="ts">
	const WIDTH = 1000;
	const HEIGHT = 200;
	// High enough resolution that even 880 cycles across the width stays a recognizably
	// dense wave rather than aliasing into noise.
	const POINTS = 2000;

	// The traveling wave's x-axis is time: the screen spans exactly one second, so a
	// frequency of f draws f cycles — count the humps at low Hz and you've read the number.
	// cyclesOnScreen always tracks frequency exactly (never frozen), so the wave keeps
	// visibly compressing all the way up — same "shorter wavelength" physics that makes
	// a real sound wave's peaks pack closer together as pitch rises.
	const VISUAL_SPEED_CAP_HZ = 24;

	let { progress = 0, frequency = 220 }: { progress?: number; frequency?: number } = $props();

	let t = $state(0);
	let travelPhase = $state(0);
	let lastTime: number | null = null;
	let frameId: number;

	function tick(time: number) {
		const secs = time / 1000;
		const dt = lastTime === null ? 0 : secs - lastTime;
		lastTime = secs;
		t = secs;

		// Accumulate incrementally so frequency changes never make the wave jump.
		// Above VISUAL_SPEED_CAP_HZ the true motion would strobe at 60fps, so the apparent
		// travel speed is capped — the shape (wavelength/compression) still tracks
		// frequency exactly; only how fast it streams by is limited for legibility.
		const visualHz = Math.min(frequency, VISUAL_SPEED_CAP_HZ);
		const omega = 2 * Math.PI * visualHz;
		travelPhase += omega * dt;

		frameId = requestAnimationFrame(tick);
	}

	$effect(() => {
		frameId = requestAnimationFrame(tick);
		return () => {
			cancelAnimationFrame(frameId);
			lastTime = null;
		};
	});

	function lerp(a: number, b: number, mix: number) {
		return a + (b - a) * mix;
	}

	// progress 0: a standing wave, fixed ends, breathing amplitude (the "guitar string" look).
	// progress 1: a traveling wave across one second of time — f humps for f Hz.
	function path(time: number, phase: number, mix: number, freq: number) {
		const mid = HEIGHT / 2;

		const standingAmplitude = 26 * Math.sin(time * 0.6);
		const travelingAmplitude = 60;
		const cyclesOnScreen = freq;

		let d = '';
		for (let i = 0; i <= POINTS; i++) {
			const x = (i / POINTS) * WIDTH;
			const envelope = Math.sin((Math.PI * i) / POINTS);

			const standingY = mid + standingAmplitude * envelope;
			const spatial = (i / POINTS) * cyclesOnScreen * Math.PI * 2;
			const travelingY = mid + travelingAmplitude * Math.sin(spatial - phase);

			const y = lerp(standingY, travelingY, mix);
			d += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
		}
		return d;
	}

	let opacity = $derived(lerp(0.25, 1, progress));
	let strokeWidth = $derived(lerp(2, 3, progress));
</script>

<svg
	class="wave"
	viewBox="0 0 {WIDTH} {HEIGHT}"
	preserveAspectRatio="none"
	aria-hidden="true"
	style="opacity: {opacity}"
>
	<path
		d={path(t, travelPhase, progress, frequency)}
		fill="none"
		stroke="var(--color-accent)"
		stroke-width={strokeWidth}
	/>
</svg>

<style>
	.wave {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
