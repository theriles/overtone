<script lang="ts">
	// The full range of human hearing, 20Hz–20kHz, on an axis that morphs between
	// linear (equal space per Hz — where doubles visibly race apart) and
	// logarithmic (equal space per doubling — where doubles land evenly spaced,
	// matching how pitch actually feels). `logMix` blends continuously between them.
	// The drawn range extends a bit past 20Hz–20kHz on both ends, greyed out, so
	// the audible boundary reads as a real edge inside the line, not the edge of
	// the drawing itself.
	const WIDTH = 1000;
	const HEIGHT = 240;
	// The axis sits below center, leaving more headroom above for octave
	// brackets and ratio arcs to stack without crowding each other.
	const AXIS_Y = HEIGHT - 90;
	const AUDIBLE_MIN = 20;
	const AUDIBLE_MAX = 20000;
	// Margins beyond the audible range are defined as a fraction of the
	// audible span on each scale independently (linear and log), so the
	// grey "inaudible" zone reads as a comparable sliver on both — and the
	// audible range itself lands centered — regardless of logMix.
	const MARGIN_FRACTION = 0.06;
	const DRAW_MIN_LINEAR = AUDIBLE_MIN - (AUDIBLE_MAX - AUDIBLE_MIN) * MARGIN_FRACTION;
	const DRAW_MAX_LINEAR = AUDIBLE_MAX + (AUDIBLE_MAX - AUDIBLE_MIN) * MARGIN_FRACTION;
	const logSpan = Math.log2(AUDIBLE_MAX) - Math.log2(AUDIBLE_MIN);
	const DRAW_MIN_LOG = Math.log2(AUDIBLE_MIN) - logSpan * MARGIN_FRACTION;
	const DRAW_MAX_LOG = Math.log2(AUDIBLE_MAX) + logSpan * MARGIN_FRACTION;

	// Reserve real screen-space padding inside the viewBox so dots and
	// labels never sit flush against the canvas edge.
	const PAD = 60;
	const PLOT_WIDTH = WIDTH - PAD * 2;

	let {
		doubles = [],
		logMix = 0,
		bracketOpacity = 0,
		zoomMix = 0,
		referenceHz = 220,
		zoomOctaves = 2,
		slices = { count: 0, opacity: 0 },
		arcs = [],
		intervals = [],
		intervalsOpacity = 0,
		dimOpacity = 1,
		circleMix = 0,
		circleGeometry = { x: 500, y: 150, radius: 300 },
		circleWalk = 0,
		circleGap = 0,
		temperamentMix = 0
	}: {
		// `name` replaces the Hz label with a letter name (e.g. "A#") once
		// the notes have been identified — the note stops being "a frequency"
		// and starts being "a name" at that point.
		doubles?: { id?: number; hz: number; opacity: number; color?: string; name?: string }[];
		logMix?: number;
		bracketOpacity?: number;
		zoomMix?: number;
		referenceHz?: number;
		zoomOctaves?: number;
		slices?: { count: number; opacity: number };
		// `peak` (0–1) staggers how high an arc's control point reaches, so
		// multiple arcs sharing a fromHz can fan out instead of stacking on
		// the same curve. Defaults to 1 (the original fixed peak height).
		// `color` overrides the default accent stroke/fill — used to call out
		// a single arc or dot (e.g. the discarded 12th fifth) as distinct.
		arcs?: {
			fromHz: number;
			toHz: number;
			opacity: number;
			label?: string;
			peak?: number;
			color?: string;
		}[];
		// Note-to-note gaps drawn as brackets, below the axis by default.
		// `label` names the gap, `color` calls out a subset (e.g. the two
		// tight gaps between naturals), and `above` lifts a bracket over the
		// line instead, so a wider span can be compared against the row of
		// smaller ones underneath without the two colliding.
		intervals?: {
			fromHz: number;
			toHz: number;
			label?: string;
			color?: string;
			above?: boolean;
		}[];
		intervalsOpacity?: number;
		// Multiplies everything except the octave brackets — axis, dots,
		// arcs, semitone/tone brackets. Lets the closing beats fade the line
		// down to just its octave markers while the keyboard takes over,
		// without also erasing the one piece of context (which octave this
		// is) still worth keeping on screen.
		dimOpacity?: number;
		circleMix?: number;
		circleGeometry?: { x: number; y: number; radius: number };
		circleWalk?: number;
		circleGap?: number;
		temperamentMix?: number;
	} = $props();

	function linearX(hz: number) {
		return PAD + ((hz - DRAW_MIN_LINEAR) / (DRAW_MAX_LINEAR - DRAW_MIN_LINEAR)) * PLOT_WIDTH;
	}

	// The log window animates from the full audible range down to a window
	// `zoomOctaves` wide, centered on the reference octave, as zoomMix goes
	// 0 → 1 — so the reference octave stays centered while a configurable
	// number of neighboring octaves stay visible around it as context.
	let sideMargin = $derived((zoomOctaves - 1) / 2);
	let targetLogMin = $derived(Math.log2(referenceHz) - sideMargin);
	let targetLogMax = $derived(Math.log2(referenceHz * 2) + sideMargin);
	let zoomedLogMin = $derived(DRAW_MIN_LOG + (targetLogMin - DRAW_MIN_LOG) * zoomMix);
	let zoomedLogMax = $derived(DRAW_MAX_LOG + (targetLogMax - DRAW_MAX_LOG) * zoomMix);

	function logX(hz: number) {
		return PAD + ((Math.log2(hz) - zoomedLogMin) / (zoomedLogMax - zoomedLogMin)) * PLOT_WIDTH;
	}

	function xFor(hz: number) {
		return linearX(hz) + (logX(hz) - linearX(hz)) * logMix;
	}

	// One coordinate function drives the existing axis and existing note nodes.
	// Bending changes their geometry, never their SVG/component identity.
	function positionFor(hz: number, radiusOffset = 0) {
		const turn = Math.log2(hz / referenceHz);
		const angle = turn * Math.PI * 2;
		const radius = circleGeometry.radius + radiusOffset;
		return {
			x: xFor(hz) * (1 - circleMix) + (circleGeometry.x + radius * Math.sin(angle)) * circleMix,
			y: AXIS_Y * (1 - circleMix) + (circleGeometry.y - radius * Math.cos(angle)) * circleMix
		};
	}
	let octavePath = $derived(Array.from({ length: 181 }, (_, i) => {
		const p = positionFor(referenceHz * 2 ** (i / 180));
		return `${i ? 'L' : 'M'} ${p.x} ${p.y}`;
	}).join(' '));
	let jumps = $derived(circleWalk * 12);
	function fifthPosition(n: number) {
		const fifth = Math.log2(1.5) * (1 - temperamentMix) + (7 / 12) * temperamentMix;
		return positionFor(referenceHz * 2 ** (((n * fifth) % 1 + 1) % 1));
	}
	let refStartX = $derived(xFor(referenceHz));
	let refEndX = $derived(xFor(referenceHz * 2));

	let audibleStartX = $derived(xFor(AUDIBLE_MIN));
	let audibleEndX = $derived(xFor(AUDIBLE_MAX));

	// Boundary labels stay readable inside the canvas even when the boundary
	// itself sits right at the edge (worst case: linear view, 20Hz boundary).
	const LABEL_MARGIN = PAD - 10;
	let startLabelX = $derived(Math.max(audibleStartX, LABEL_MARGIN));
	let endLabelX = $derived(Math.min(audibleEndX, WIDTH - LABEL_MARGIN));

	// On the linear view, doubles below the fundamental crush into a few
	// pixels of each other. A label only draws if it has room: far enough
	// from its nearest neighbor that the two wouldn't overlap. As the log
	// morph spreads the dots out, labels reappear on their own. Letter names
	// ("A#") are much narrower than Hz numbers ("220"), so they need less
	// clearance — important once 12 named notes are packed into one octave.
	const LABEL_GAP = 30;
	const NAME_LABEL_GAP = 16;
	let dotPositions = $derived.by(() => {
		const sorted = doubles
			.map((d) => ({ ...d, id: d.id ?? d.hz, ...positionFor(d.hz),
				lineX: xFor(d.hz),
				opacity: d.opacity * (d.hz >= referenceHz && d.hz < referenceHz * 2 ? 1 : 1 - circleMix)
			}))
			.sort((a, b) => a.lineX - b.lineX);
		return sorted.map((d, i) => {
			const prev = sorted[i - 1];
			const next = sorted[i + 1];
			const gap = d.name ? NAME_LABEL_GAP : LABEL_GAP;
			const roomBefore = !prev || d.lineX - prev.lineX >= gap;
			const roomAfter = !next || next.lineX - d.lineX >= gap;
			return { ...d, showLabel: (circleMix > 0.5 && Boolean(d.name)) || d.color === 'var(--color-warn)' || (roomBefore && roomAfter) };
		});
	});
	let arrival = $derived(dotPositions.find((dot) => dot.color === 'var(--color-warn)'));
</script>

<svg
	class="line"
	viewBox="0 0 {WIDTH} {HEIGHT}"
	preserveAspectRatio="xMidYMin meet"
	style="overflow: visible"
	role="img"
	aria-label={circleMix > 0.5 ? 'The pitch line wrapped into an octave circle' : 'The range of audible pitch'}
>
	<defs>
		<clipPath id="stage-clip">
			<rect x={circleMix > 0 ? -10000 : PAD} y={circleMix > 0 ? -10000 : 0} width={circleMix > 0 ? 20000 : PLOT_WIDTH} height={circleMix > 0 ? 20000 : HEIGHT} />
		</clipPath>
		<marker
			id="arc-arrow"
			viewBox="0 0 10 10"
			refX="8"
			refY="5"
			markerWidth="7"
			markerHeight="7"
			orient="auto-start-reverse"
		>
			<path d="M 0 0 L 10 5 L 0 10 z" fill="var(--color-accent)" />
		</marker>
		<marker
			id="arc-arrow-warn"
			viewBox="0 0 10 10"
			refX="8"
			refY="5"
			markerWidth="7"
			markerHeight="7"
			orient="auto-start-reverse"
		>
			<path d="M 0 0 L 10 5 L 0 10 z" fill="var(--color-warn)" />
		</marker>
	</defs>

	<g clip-path="url(#stage-clip)">
		<g style="opacity: {dimOpacity}">
			<!-- Inaudible zones, greyed out, on either side of the audible range.
			     Fades out as the zoom homes in, since they're off past the
			     neighboring octaves and no longer relevant context. -->
			<g style="opacity: {1 - zoomMix}">
				<line x1={PAD} y1={AXIS_Y} x2={audibleStartX} y2={AXIS_Y} stroke="var(--color-border)" stroke-width="3" />
				<line x1={audibleEndX} y1={AXIS_Y} x2={WIDTH - PAD} y2={AXIS_Y} stroke="var(--color-border)" stroke-width="3" />

				<line x1={audibleStartX} y1={AXIS_Y - 10} x2={audibleStartX} y2={AXIS_Y + 10} stroke="var(--color-text-muted)" stroke-width="2" />
				<line x1={audibleEndX} y1={AXIS_Y - 10} x2={audibleEndX} y2={AXIS_Y + 10} stroke="var(--color-text-muted)" stroke-width="2" />

				<text x={startLabelX} y={AXIS_Y + 44} text-anchor="middle" class="range-label">{AUDIBLE_MIN} Hz</text>
				<text x={endLabelX} y={AXIS_Y + 44} text-anchor="middle" class="range-label">{AUDIBLE_MAX} Hz</text>
			</g>

			<!-- The audible range itself. Outside the reference octave it dims to a
			     muted (not invisible) grey as the zoom homes in, so the flanking
			     octaves stay visible as context; the reference octave's segment
			     stays put and strengthens. -->
			<line
				x1={audibleStartX}
				y1={AXIS_Y}
				x2={refStartX}
				y2={AXIS_Y}
				stroke="var(--color-border)"
				stroke-width="3"
				style="opacity: {(1 - zoomMix * 0.6) * (1 - circleMix)}"
			/>
			<path data-pitch-axis d={octavePath} fill="none" stroke="var(--color-accent)" stroke-width="3" />
			<line
				x1={refEndX}
				y1={AXIS_Y}
				x2={audibleEndX}
				y2={AXIS_Y}
				stroke="var(--color-border)"
				stroke-width="3"
				style="opacity: {(1 - zoomMix * 0.6) * (1 - circleMix)}"
			/>

			<!-- Equal-division tick marks inside the reference octave: the "just
			     chop it with a ruler" idea, shown so it can feel arbitrary. -->
			{#if slices.opacity > 0 && slices.count > 1}
				<g style="opacity: {slices.opacity}">
					{#each Array(slices.count - 1) as _, i (i)}
						{@const x = refStartX + ((i + 1) / slices.count) * (refEndX - refStartX)}
						<line x1={x} y1={AXIS_Y - 14} x2={x} y2={AXIS_Y + 14} stroke="var(--color-text-muted)" stroke-width="2" />
					{/each}
				</g>
			{/if}

			<!-- Jump arcs: a ratio move from one pitch to another (e.g. ×3, then
			     the ÷2 fold back into the octave), drawn above the axis. -->
			{#each arcs as arc (arc.fromHz + '-' + arc.toHz)}
				{@const ax1 = xFor(arc.fromHz)}
				{@const ax2 = xFor(arc.toHz)}
				{@const arcEndY = AXIS_Y - 14}
				{@const peak = arc.peak ?? 1}
				{@const controlY = arcEndY - 8 - peak * 70}
				{@const arcPeakY = 0.5 * arcEndY + 0.5 * controlY}
				{#if arc.opacity > 0}
					<g style="opacity: {arc.opacity * (1 - circleMix)}">
						<path
							d="M {ax1} {arcEndY} Q {(ax1 + ax2) / 2} {controlY} {ax2} {arcEndY}"
							fill="none"
							stroke={arc.color ?? 'var(--color-accent)'}
							stroke-width="2"
							marker-end="url(#{arc.color ? 'arc-arrow-warn' : 'arc-arrow'})"
						/>
						{#if arc.label}
							<text x={(ax1 + ax2) / 2} y={arcPeakY - 10} text-anchor="middle" class="octave-label">
								{arc.label}
							</text>
						{/if}
					</g>
				{/if}
			{/each}
		</g>

		{#if bracketOpacity > 0}
			{#each dotPositions as dot (dot.id)}
				{@const next = dotPositions.find((d) => Math.abs(d.hz / dot.hz - 2) < 0.001)}
				{#if next}
					{@const roomForLabel = next.x - dot.x >= 60}
					{@const isReference = dot.hz === referenceHz && next.hz === referenceHz * 2}
					{@const fade = isReference ? 1 : 1 - zoomMix * 0.6}
					<g style="opacity: {bracketOpacity * Math.min(dot.opacity, next.opacity) * fade * (1 - circleMix)}">
						<line x1={dot.x} y1={AXIS_Y - 90} x2={next.x} y2={AXIS_Y - 90} stroke="var(--color-text-muted)" stroke-width="2" />
						<line x1={dot.x} y1={AXIS_Y - 84} x2={dot.x} y2={AXIS_Y - 96} stroke="var(--color-text-muted)" stroke-width="2" />
						<line x1={next.x} y1={AXIS_Y - 84} x2={next.x} y2={AXIS_Y - 96} stroke="var(--color-text-muted)" stroke-width="2" />
						{#if roomForLabel}
							<text x={(dot.x + next.x) / 2} y={AXIS_Y - 102} text-anchor="middle" class="octave-label">
								octave
							</text>
						{/if}
					</g>
				{/if}
			{/each}
		{/if}

		<g style="opacity: {dimOpacity}">
			{#each dotPositions as dot (dot.id)}
				{@const onScreen = dot.x >= PAD - 1 && dot.x <= WIDTH - PAD + 1}
				<g style="opacity: {dot.opacity}" data-pitch-id={dot.id}>
					<circle cx={dot.x} cy={dot.y} r={9 * (1 - circleMix) + circleGeometry.radius * 0.03 * circleMix} fill={dot.color === 'var(--color-warn)' && temperamentMix === 1 ? 'var(--color-accent)' : dot.color ?? 'var(--color-accent)'} />
					{#if dot.showLabel && (onScreen || circleMix > 0) && (circleMix < 0.99 || dot.name)}
						{@const label = positionFor(dot.hz, dot.color ? -32 : 34)}
						<text
							x={label.x + (dot.color ? 26 * circleMix : 0)}
							y={(dot.color === 'var(--color-warn)' ? AXIS_Y - 22 : AXIS_Y + 26) * (1 - circleMix) + label.y * circleMix}
							text-anchor="middle"
							class="hz-label"
							style="font-size: {18 * (1 - circleMix) + circleGeometry.radius * 0.12 * circleMix}px; opacity: {dot.opacity}; fill: {dot.color ?? 'var(--color-text-muted)'}"
						>
							{dot.name ?? Math.round(dot.hz)}
						</text>
					{/if}
				</g>
			{/each}

			<!-- Note-to-note gaps, bracketed. The row below the axis carries the
			     small steps; anything marked `above` sits over the line so a
			     wider span can be read against them without overlapping. -->
			{#if intervalsOpacity > 0}
				{#each intervals as interval (interval.fromHz + '-' + interval.toHz + (interval.above ? '-a' : ''))}
					{@const ix1 = xFor(interval.fromHz)}
					{@const ix2 = xFor(interval.toHz)}
					{@const barY = interval.above ? AXIS_Y - 40 : AXIS_Y + 50}
					{@const tickTop = interval.above ? AXIS_Y - 46 : AXIS_Y + 44}
					{@const tickBottom = interval.above ? AXIS_Y - 34 : AXIS_Y + 56}
					{@const labelY = interval.above ? AXIS_Y - 50 : AXIS_Y + 70}
					{@const stroke = interval.color ?? 'var(--color-text-muted)'}
					<!-- A called-out bracket also draws heavier, so it reads as
					     distinct even before the colour registers. -->
					{@const weight = interval.color ? 3.5 : 2}
					{@const roomForLabel = interval.label && ix2 - ix1 >= 50}
					<g style="opacity: {intervalsOpacity * (1 - circleMix)}">
						<line x1={ix1} y1={barY} x2={ix2} y2={barY} stroke={stroke} stroke-width={weight} />
						<line x1={ix1} y1={tickTop} x2={ix1} y2={tickBottom} stroke={stroke} stroke-width={weight} />
						<line x1={ix2} y1={tickTop} x2={ix2} y2={tickBottom} stroke={stroke} stroke-width={weight} />
						{#if roomForLabel}
							<text
								x={(ix1 + ix2) / 2}
								y={labelY}
								text-anchor="middle"
								class="interval-label"
								style="fill: {stroke}"
							>
								{interval.label}
							</text>
						{/if}
					</g>
				{/each}
			{/if}
		</g>
	</g>
	<g opacity={circleMix}>
		{#each Array(12) as _, i}
			{@const from = fifthPosition(i)}
			{@const to = fifthPosition(i + 1)}
			<line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="var(--color-accent)" stroke-width="2" opacity={Math.min(1, Math.max(0, jumps - i)) * 0.35} />
		{/each}
		<rect x={circleGeometry.x - circleGeometry.radius * 0.48} y={circleGeometry.y - circleGeometry.radius * 0.2} width={circleGeometry.radius * 0.96} height={circleGeometry.radius * 0.4} rx="12" fill="var(--color-bg)" />
		<text x={circleGeometry.x} y={circleGeometry.y - circleGeometry.radius * 0.06} text-anchor="middle" class="circle-label" style="font-size: {circleGeometry.radius * 0.08}px">ONE OCTAVE</text>
		<text x={circleGeometry.x} y={circleGeometry.y + circleGeometry.radius * 0.1} text-anchor="middle" class="circle-count" style="font-size: {circleGeometry.radius * 0.13}px">{Math.floor(jumps + 0.00001)} / 12 jumps</text>
		{#if arrival}
			<g opacity={circleGap}>
				<path d="M {arrival.x + 12} {arrival.y - 6} L {circleGeometry.x + circleGeometry.radius * 0.8} {circleGeometry.y - circleGeometry.radius - 48}" fill="none" stroke="var(--color-text-muted)" stroke-width="1.5" />
				<text x={circleGeometry.x + circleGeometry.radius * 0.85} y={circleGeometry.y - circleGeometry.radius - 56} text-anchor="end" class="circle-count" style="font-size: {circleGeometry.radius * 0.13}px">{arrival.hz.toFixed(1)} Hz</text>
			</g>
		{/if}
	</g>
</svg>

<style>
	.circle-label { font-family: var(--font-sans); font-size: 16px; letter-spacing: 0.1em; fill: var(--color-text-muted); }
	.circle-count { font-family: var(--font-sans); font-size: 24px; fill: var(--color-text); font-variant-numeric: tabular-nums; }

	.line {
		display: block;
		width: 100%;
		height: 100%;
	}

	.hz-label {
		font-family: var(--font-sans);
		font-size: 18px;
		font-variant-numeric: tabular-nums;
		fill: var(--color-text-muted);
	}

	.range-label {
		font-family: var(--font-sans);
		font-size: 15px;
		font-variant-numeric: tabular-nums;
		fill: var(--color-text-muted);
		opacity: 0.7;
	}

	.octave-label {
		font-family: var(--font-sans);
		font-size: 15px;
		fill: var(--color-text-muted);
	}

	.interval-label {
		font-family: var(--font-sans);
		font-size: 12px;
		fill: var(--color-text-muted);
		opacity: 0.85;
	}
</style>
