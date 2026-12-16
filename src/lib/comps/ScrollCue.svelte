<div class="scroll-cue" aria-hidden="true">
	<span class="chevron"></span>
</div>

<style>
	.scroll-cue {
		position: absolute;
		bottom: var(--space-5);
		left: 50%;
		transform: translateX(-50%);
		z-index: 1;
	}

	.chevron {
		display: block;
		width: 2rem;
		height: 2rem;
		border-right: 0.3rem solid var(--color-text);
		border-bottom: 0.3rem solid var(--color-text);
		transform: rotate(45deg);
		opacity: 0.8;
		animation: bob 2s ease-in-out infinite;
	}

	@keyframes bob {
		0%,
		100% {
			transform: rotate(45deg) translate(0, 0);
			opacity: 0.5;
		}
		50% {
			transform: rotate(45deg) translate(0.6rem, 0.6rem);
			opacity: 1;
		}
	}
</style>
