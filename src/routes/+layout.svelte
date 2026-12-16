<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import '$lib/styles/global.css';

	let { children } = $props();

	const title = "Overtone · Let's invent music from scratch";
	const description =
		'An interactive explainer: start from a vibrating string and rebuild notes, octaves, the twelve-note scale and the scales of the world. Turn your sound on.';
	const site = 'https://theriles.github.io/overtone';
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta name="theme-color" content="#faf8f4" />
	<link rel="icon" href={favicon} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content="{site}/" />
	<meta property="og:image" content="{site}/og.png" />
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>

{@render children()}
