<script lang="ts">
	const GLYPHS = ['♪', '♫', '♩', '♬'];

	type Note = {
		glyph: string;
		startX: number;
		startY: number;
		endX: number;
		endY: number;
		size: number;
		duration: number;
		delay: number;
		rotate: number;
	};

	function randomEdgePoint() {
		return { x: Math.random() * 100, y: Math.random() * 100 };
	}

	const notes: Note[] = Array.from({ length: 5 }, (_, i) => {
		const start = randomEdgePoint();
		const end = randomEdgePoint();
		return {
			glyph: GLYPHS[i % GLYPHS.length],
			startX: start.x,
			startY: start.y,
			endX: end.x - start.x,
			endY: end.y - start.y,
			size: 1 + Math.random() * 1.6,
			duration: 16 + Math.random() * 12,
			delay: -(Math.random() * 20),
			rotate: Math.random() * 60 - 30
		};
	});
</script>

<div class="notes" aria-hidden="true">
	{#each notes as note}
		<span
			class="note"
			style="
				left: {note.startX}%;
				top: {note.startY}%;
				font-size: {note.size}rem;
				animation-duration: {note.duration}s;
				animation-delay: {note.delay}s;
				--dx: {note.endX}vw;
				--dy: {note.endY}vh;
				--rotate: {note.rotate}deg;
			"
		>
			{note.glyph}
		</span>
	{/each}
</div>

<style>
	.notes {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.note {
		position: absolute;
		color: var(--color-accent);
		opacity: 0;
		animation-name: float;
		animation-timing-function: linear;
		animation-iteration-count: infinite;
	}

	@keyframes float {
		0% {
			transform: translate(0, 0) rotate(0deg);
			opacity: 0;
		}
		10% {
			opacity: 0.35;
		}
		90% {
			opacity: 0.2;
		}
		100% {
			transform: translate(var(--dx), var(--dy)) rotate(var(--rotate));
			opacity: 0;
		}
	}
</style>
