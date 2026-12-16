<script lang="ts">
	import FloatingNotes from '$lib/comps/FloatingNotes.svelte';

	let {
		sectionRef = $bindable(null),
		waveSlotRef = $bindable(null)
	}: { sectionRef?: HTMLElement | null; waveSlotRef?: HTMLElement | null } = $props();
</script>

<section class="welcome" bind:this={sectionRef}>
	<div class="wave-slot" bind:this={waveSlotRef} aria-hidden="true"></div>
	<FloatingNotes />
	<h1>Let's invent music from scratch</h1>
</section>

<style>
	.welcome {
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

	.wave-slot {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 100vw;
		height: 200px;
		transform: translate(-50%, -50%);
		pointer-events: none;
	}

	h1 {
		position: relative;
		z-index: 1;
		/* 22ch breaks this title across two lines ("Let's invent music" /
		   "from scratch") rather than three, which reads as a title card
		   instead of a paragraph. */
		max-width: 22ch;
		/* Smaller than --size-h1: that clamp was sized for a short, two-word
		   title ("Welcome to Overtone"), and a full sentence at the same
		   scale wraps into an oversized mess. */
		font-size: clamp(2.4rem, 6vw, 4.5rem);
	}
</style>
