<script lang="ts">
	// A string fixed at both ends, drawn top-to-bottom. It can vibrate in more than
	// one shape at once: as a single whole arc (mode 1), as two half-arcs bowing
	// opposite each other (mode 2), as three thirds (mode 3), and so on. Summing
	// several modes together is exactly what a real plucked string does.
	const WIDTH = 220;
	const HEIGHT = 640;
	const POINTS = 200;
	const AMPLITUDE = 95;

	let {
		modes,
		color = 'var(--color-accent)',
		opacity = 1
	}: { modes: number[]; color?: string; opacity?: number } = $props();

	let t = $state(0);
	let frameId: number;

	function tick(time: number) {
		t = time / 1000;
		frameId = requestAnimationFrame(tick);
	}

	$effect(() => {
		frameId = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frameId);
	});

	const STRING_TOP = 10;
	const STRING_BOTTOM = HEIGHT - 10;

	let path = $derived.by(() => {
		const mid = WIDTH / 2;
		const activeModes = modes.length > 0 ? modes : [];

		let d = '';
		for (let i = 0; i <= POINTS; i++) {
			const u = i / POINTS;
			const y = STRING_TOP + u * (STRING_BOTTOM - STRING_TOP);

			let x = 0;
			for (const n of activeModes) {
				const shape = Math.sin(n * Math.PI * u);
				const oscillation = Math.cos(n * t * 2);
				x += (AMPLITUDE / Math.sqrt(activeModes.length) / n) * shape * oscillation;
			}

			d += i === 0 ? `M ${mid + x} ${y}` : ` L ${mid + x} ${y}`;
		}
		return d;
	});
</script>

<svg
	class="string"
	viewBox="0 0 {WIDTH} {HEIGHT}"
	preserveAspectRatio="none"
	role="img"
	aria-label="A vibrating string, mounted in a harp-like frame"
	style="opacity: {opacity}"
>
	<!-- A minimal harp-like frame: two rails converging slightly, crossbars at
	     each end — enough to read as "mounted instrument," not a floating graph. -->
	<g class="frame">
		<line
			x1={WIDTH / 2 - 30}
			y1="10"
			x2={WIDTH / 2 - 14}
			y2={HEIGHT - 10}
			stroke="var(--color-border)"
			stroke-width="6"
			stroke-linecap="round"
		/>
		<line
			x1={WIDTH / 2 + 30}
			y1="10"
			x2={WIDTH / 2 + 14}
			y2={HEIGHT - 10}
			stroke="var(--color-border)"
			stroke-width="6"
			stroke-linecap="round"
		/>
		<line
			x1={WIDTH / 2 - 30}
			y1="10"
			x2={WIDTH / 2 + 30}
			y2="10"
			stroke="var(--color-text-muted)"
			stroke-width="7"
			stroke-linecap="round"
		/>
		<line
			x1={WIDTH / 2 - 14}
			y1={HEIGHT - 10}
			x2={WIDTH / 2 + 14}
			y2={HEIGHT - 10}
			stroke="var(--color-text-muted)"
			stroke-width="7"
			stroke-linecap="round"
		/>
	</g>

	<path d={path} fill="none" stroke={color} stroke-width="4" stroke-linecap="round" />

	<circle cx={WIDTH / 2} cy="10" r="5" fill="var(--color-text-muted)" />
	<circle cx={WIDTH / 2} cy={HEIGHT - 10} r="5" fill="var(--color-text-muted)" />
</svg>

<style>
	.string {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
