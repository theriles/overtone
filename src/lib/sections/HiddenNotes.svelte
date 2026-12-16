<script lang="ts">
	import VerticalString from '$lib/comps/VerticalString.svelte';
	import { HarmonicSeries } from '$lib/audio';

	const FUNDAMENTAL = 220;
	const MAX_MODE = 6;
	const ALL_MODES = Array.from({ length: MAX_MODE }, (_, i) => i + 1);

	// The real string always moves this way — every mode, all at once, untouched.
	// The user never controls it; they only get to hear it and try to rebuild it.
	let built = $state<number[]>([]);
	let matched = $derived(built.length === MAX_MODE);

	let playingReal = $state(false);
	let playingBuilt = $state(false);
	const realTone = new HarmonicSeries();
	const builtTone = new HarmonicSeries();

	function toggleReal() {
		if (playingReal) {
			realTone.stop();
		} else {
			realTone.start(FUNDAMENTAL, ALL_MODES);
		}
		playingReal = !playingReal;
	}

	function toggleBuilt() {
		if (playingBuilt) {
			builtTone.stop();
		} else {
			builtTone.start(FUNDAMENTAL, built);
		}
		playingBuilt = !playingBuilt;
	}

	$effect(() => {
		if (playingBuilt) builtTone.setModes(built);
	});

	function toggleMode(n: number) {
		built = built.includes(n) ? built.filter((m) => m !== n) : [...built, n].sort((a, b) => a - b);
	}

	function describeMode(n: number) {
		return n === 1 ? 'fits once' : `fits ${n} times`;
	}

	function modeHz(n: number) {
		return `${FUNDAMENTAL * n} Hz`;
	}
</script>

<section class="hidden-notes">
	<div class="stage">
		<div class="stage-col">
			<div class="string-box">
				<VerticalString modes={ALL_MODES} />
			</div>
			<button class="play" onclick={toggleReal}>{playingReal ? 'Stop' : 'Play'}</button>
			<span class="caption">the real string, {FUNDAMENTAL} Hz fundamental</span>
		</div>

		<div class="stage-col">
			<div class="string-box">
				<VerticalString modes={built} color="var(--color-text)" opacity={built.length ? 1 : 0.3} />
			</div>
			<button class="play" onclick={toggleBuilt} disabled={built.length === 0}>
				{playingBuilt ? 'Stop' : 'Play'}
			</button>
			<span class="caption">{matched ? 'close enough to hear it' : 'your reconstruction'}</span>
		</div>
	</div>

	<div class="panel">
		<h2>Nature doesn't produce single notes</h2>

		<p class="status">
			{#if built.length === 0}
				Rebuild the real string, piece by piece.
			{:else if !matched}
				Getting closer.
			{:else}
				Close enough to hear it &mdash; these are <strong>harmonics</strong>.
			{/if}
		</p>

		<div class="pieces">
			{#each ALL_MODES as n}
				<button class="piece" class:added={built.includes(n)} onclick={() => toggleMode(n)}>
					<span class="piece-preview">
						<VerticalString modes={[n]} opacity={built.includes(n) ? 1 : 0.6} />
					</span>
					<span class="piece-label">{describeMode(n)}</span>
					<span class="piece-hz">{modeHz(n)}</span>
				</button>
			{/each}
		</div>
	</div>
</section>

<style>
	.hidden-notes {
		height: 100svh;
		display: grid;
		grid-template-columns: minmax(14rem, 34%) 1fr;
		grid-template-rows: 100%;
		overflow: hidden;
	}

	.stage {
		box-sizing: border-box;
		height: 100%;
		display: flex;
		justify-content: center;
		align-items: stretch;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-3);
		overflow: hidden;
	}

	.stage-col {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.string-box {
		flex: 1;
		width: 6rem;
		max-width: 40%;
		min-height: 0;
		/* flex: 1 fills exactly the leftover space after the button and
		   caption, so a max-height percentage sits above that natural size
		   and never binds — this scales the rendered string down instead,
		   which shrinks it regardless of how much leftover space there is. */
		transform: scaleY(0.9);
		transform-origin: top center;
	}

	.caption {
		font-size: 0.8rem;
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.08em;
		text-align: center;
	}

	.panel {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-5);
		overflow: hidden;
	}

	h2 {
		font-size: clamp(2rem, 4.5vw, 3rem);
		margin: 0;
	}

	.status {
		max-width: 56ch;
		font-size: 1.15rem;
		color: var(--color-text-muted);
		margin: 0;
	}

	.status strong {
		color: var(--color-text);
		font-weight: 600;
	}

	/* A 6-column grid so the six pieces span the panel's full width edge to
	   edge, instead of small fixed-size buttons wrapping in the middle of
	   the space. Capped at max-height rather than flex: 1, so the row
	   claims a generous but bounded slice of the panel instead of
	   stretching to fill whatever's left. */
	.pieces {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: var(--space-2);
		max-height: 13rem;
	}

	.piece {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		width: 100%;
		height: 100%;
		min-height: 0;
		font-family: var(--font-sans);
		font-size: 0.8rem;
		padding: 0.6rem 0.4rem;
		border-radius: 0.9rem;
		border: 1px solid var(--color-border);
		background: var(--color-bg);
		color: var(--color-text-muted);
		cursor: pointer;
	}

	.piece-label {
		white-space: nowrap;
	}

	.piece-hz {
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-text-muted);
		opacity: 0.8;
	}

	.piece:hover:not(:disabled) {
		border-color: var(--color-accent);
		color: var(--color-accent);
	}

	.piece.added {
		border-color: var(--color-accent);
		color: var(--color-accent);
		background: color-mix(in srgb, var(--color-accent) 12%, transparent);
		cursor: default;
	}

	/* Fills whatever room .piece has left above its label, rather than the
	   small fixed-size icon it used to be — this is the actual content of
	   the section, so it should read as the main visual, not a thumbnail. */
	.piece-preview {
		width: 100%;
		flex: 1;
		min-height: 0;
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
		white-space: nowrap;
	}

	.play:hover:not(:disabled) {
		border-color: var(--color-accent);
		color: var(--color-accent);
	}

	.play:disabled {
		opacity: 0.4;
		cursor: default;
	}

	/* Phones: the strings sit on top, the text and pieces below. */
	@media (max-width: 48rem) {
		.hidden-notes {
			grid-template-columns: 1fr;
			grid-template-rows: 40% 60%;
		}

		.stage {
			padding: var(--space-2) var(--space-2) 0;
			gap: var(--space-4);
		}

		.string-box {
			max-width: none;
			width: 4rem;
		}

		.caption {
			font-size: 0.7rem;
			max-width: 9rem;
		}

		.play {
			font-size: 0.95rem;
			padding: 0.5rem 1.1rem;
		}

		.panel {
			justify-content: flex-start;
			gap: var(--space-2);
			padding: var(--space-2) var(--space-3) var(--space-3);
		}

		h2 {
			font-size: 1.75rem;
		}

		.status {
			font-size: 1rem;
		}

		.pieces {
			grid-template-columns: repeat(3, 1fr);
			gap: var(--space-1);
			flex: 1;
			min-height: 0;
			max-height: none;
		}

		.piece {
			padding: 0.4rem 0.3rem;
			font-size: 0.75rem;
		}
	}
</style>
