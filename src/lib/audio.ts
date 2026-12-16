import { base } from '$app/paths';

// Plays a fundamental frequency together with a chosen set of whole-number
// multiples of it (harmonics) — the actual sum a real vibrating string produces,
// not a single pure tone. Each harmonic n is quieter than the fundamental by 1/n,
// matching the relative loudness of higher modes on a real string.
export class HarmonicSeries {
	private ctx: AudioContext | null = null;
	private voices = new Map<number, { osc: OscillatorNode; gain: GainNode }>();
	private master: GainNode | null = null;
	private fundamental = 220;

	get isPlaying() {
		return this.master !== null;
	}

	start(fundamental: number, modes: number[]) {
		if (this.master) return;

		this.ctx ??= new AudioContext();
		const ctx = this.ctx;
		this.fundamental = fundamental;

		this.master = ctx.createGain();
		this.master.gain.value = 0;
		this.master.connect(ctx.destination);

		const now = ctx.currentTime;
		this.master.gain.setValueAtTime(0, now);
		this.master.gain.linearRampToValueAtTime(0.2, now + 0.4);

		for (const n of modes) {
			this.addVoice(n);
		}
	}

	setModes(modes: number[]) {
		if (!this.ctx) return;
		const wanted = new Set(modes);

		for (const [n, voice] of this.voices) {
			if (!wanted.has(n)) this.removeVoice(n, voice);
		}
		for (const n of wanted) {
			if (!this.voices.has(n)) this.addVoice(n);
		}
	}

	setFundamental(fundamental: number) {
		if (!this.ctx) return;
		this.fundamental = fundamental;
		const now = this.ctx.currentTime;
		for (const [n, voice] of this.voices) {
			voice.osc.frequency.setTargetAtTime(fundamental * n, now, 0.01);
		}
	}

	private addVoice(n: number) {
		if (!this.ctx || !this.master || this.voices.has(n)) return;
		const ctx = this.ctx;

		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = 'sine';
		osc.frequency.value = this.fundamental * n;

		// Plucked, not swelled in: a fast attack, then the same kind of decay
		// a real string does while it rings — quick at first, settling into a
		// long, quiet sustain instead of holding flat at peak forever (which
		// is what reads as an organ or pad rather than a string). Higher
		// harmonics fall further and decay faster than the fundamental, so
		// a plucked string starts bright before mellowing out.
		const now = ctx.currentTime;
		const peak = 1 / n;
		const sustainFloor = peak * (0.55 / (1 + 0.4 * (n - 1)));
		const decayTime = 3.2 / n ** 0.35;
		gain.gain.setValueAtTime(0, now);
		gain.gain.linearRampToValueAtTime(peak, now + 0.012);
		gain.gain.exponentialRampToValueAtTime(sustainFloor, now + 0.012 + decayTime);

		osc.connect(gain).connect(this.master);
		osc.start();

		this.voices.set(n, { osc, gain });
	}

	private removeVoice(n: number, voice: { osc: OscillatorNode; gain: GainNode }) {
		if (!this.ctx) return;
		const now = this.ctx.currentTime;
		voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
		voice.gain.gain.linearRampToValueAtTime(0, now + 0.15);
		voice.osc.stop(now + 0.16);
		this.voices.delete(n);
	}

	stop() {
		if (!this.ctx || !this.master) return;
		const ctx = this.ctx;
		const now = ctx.currentTime;

		this.master.gain.setValueAtTime(this.master.gain.value, now);
		this.master.gain.linearRampToValueAtTime(0, now + 0.4);
		for (const { osc } of this.voices.values()) {
			osc.stop(now + 0.41);
		}

		this.voices.clear();
		this.master = null;
	}
}

// Real Salamander Grand Piano recordings, sampled every minor third.
// Nearby notes use playback-rate tuning (at most two semitones here).
// Credits and the original license notice live alongside the local samples.
export class Melody {
	private ctx: AudioContext | null = null;
	private buffers = new Map<number, AudioBuffer>();
	private loading: Promise<void> | null = null;
	private scheduled: { source: AudioBufferSourceNode; gain: GainNode }[] = [];
	private endTimer: ReturnType<typeof setTimeout> | null = null;
	private noteTimers: ReturnType<typeof setTimeout>[] = [];
	private generation = 0;

	private static readonly NOTE_GAP = 0.34;
	private static readonly NOTE_LENGTH = 1.8;
	private static readonly SAMPLES = [
		{ midi: 57, file: 'A3' },
		{ midi: 60, file: 'C4' },
		{ midi: 63, file: 'Ds4' },
		{ midi: 66, file: 'Fs4' },
		{ midi: 69, file: 'A4' },
		{ midi: 72, file: 'C5' },
		{ midi: 75, file: 'Ds5' }
	];

	private load(ctx: AudioContext) {
		if (!this.loading) {
			this.loading = Promise.all(
				Melody.SAMPLES.map(async ({ midi, file }) => {
					if (this.buffers.has(midi)) return;
					const response = await fetch(`${base}/audio/piano/${file}.mp3`);
					if (!response.ok) throw new Error(`Could not load piano sample: ${file}`);
					const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
					this.buffers.set(midi, buffer);
				})
			).then(() => {}).catch((error) => {
				this.loading = null;
				throw error;
			});
		}
		return this.loading;
	}

	async play(frequencies: number[], onDone?: () => void, onNote?: (index: number) => void) {
		this.stop();
		if (frequencies.length === 0) return;
		const generation = this.generation;
		this.ctx ??= new AudioContext();
		const ctx = this.ctx;

		// Resume during the click gesture, before waiting for sample downloads.
		await Promise.all([ctx.resume(), this.load(ctx)]);
		if (generation !== this.generation) return;

		const start = ctx.currentTime + 0.05;
		frequencies.forEach((hz, i) => {
			const midi = 69 + 12 * Math.log2(hz / 440);
			const sample = Melody.SAMPLES.reduce((nearest, candidate) =>
				Math.abs(candidate.midi - midi) < Math.abs(nearest.midi - midi) ? candidate : nearest
			);
			const source = ctx.createBufferSource();
			const gain = ctx.createGain();
			source.buffer = this.buffers.get(sample.midi)!;
			source.playbackRate.value = 2 ** ((midi - sample.midi) / 12);
			const at = start + i * Melody.NOTE_GAP;
			// Preserve the recorded hammer attack and decay; fade only the tail.
			gain.gain.setValueAtTime(0.7, at);
			gain.gain.setValueAtTime(0.7, at + Melody.NOTE_LENGTH - 0.4);
			gain.gain.linearRampToValueAtTime(0, at + Melody.NOTE_LENGTH);
			source.connect(gain).connect(ctx.destination);
			source.onended = () => {
				source.disconnect();
				gain.disconnect();
			};
			source.start(at);
			source.stop(at + Melody.NOTE_LENGTH);
			this.scheduled.push({ source, gain });

			if (onNote) {
				this.noteTimers.push(setTimeout(() => {
					if (generation === this.generation) onNote(i);
				}, Math.max(0, (at - ctx.currentTime) * 1000)));
			}
		});

		const totalMs =
			(start + (frequencies.length - 1) * Melody.NOTE_GAP + Melody.NOTE_LENGTH - ctx.currentTime) * 1000;
		this.endTimer = setTimeout(() => {
			this.scheduled = [];
			this.noteTimers = [];
			this.endTimer = null;
			if (generation === this.generation) onDone?.();
		}, totalMs);
	}

	stop() {
		// Invalidates pending loads as well as already scheduled notes.
		this.generation++;
		if (this.endTimer !== null) clearTimeout(this.endTimer);
		this.endTimer = null;
		for (const timer of this.noteTimers) clearTimeout(timer);
		this.noteTimers = [];
		const now = this.ctx?.currentTime ?? 0;
		for (const { source, gain } of this.scheduled) {
			gain.gain.cancelScheduledValues(now);
			gain.gain.setValueAtTime(gain.gain.value, now);
			gain.gain.linearRampToValueAtTime(0, now + 0.04);
			source.stop(now + 0.05);
		}
		this.scheduled = [];
	}

	dispose() {
		this.stop();
		void this.ctx?.close();
		this.ctx = null;
		this.buffers.clear();
		this.loading = null;
	}
}

export class Tone {
	private ctx: AudioContext | null = null;
	private osc: OscillatorNode | null = null;
	private gain: GainNode | null = null;
	// The previous voice's fade-out, still finishing on its own detached nodes.
	private fadingOsc: OscillatorNode | null = null;

	get isPlaying() {
		return this.osc !== null;
	}

	start(frequency: number) {
		if (this.osc) return;

		this.ctx ??= new AudioContext();
		const ctx = this.ctx;

		// Force any still-fading voice to finish immediately, so it can never overlap
		// with the new one we're about to start.
		this.fadingOsc?.stop(ctx.currentTime);
		this.fadingOsc = null;

		const osc = ctx.createOscillator();
		const gain = ctx.createGain();

		osc.type = 'sine';
		osc.frequency.value = frequency;

		osc.connect(gain).connect(ctx.destination);
		osc.start();

		// Ramp up instead of snapping to avoid a click at the start of the tone. The ramp
		// needs an explicit anchor before it, and needs to be slow relative to the wave's
		// own period — a 50ms ramp is itself a sharp transient at low frequencies.
		const now = ctx.currentTime;
		gain.gain.setValueAtTime(0, now);
		gain.gain.linearRampToValueAtTime(0.2, now + 0.4);

		this.osc = osc;
		this.gain = gain;
	}

	setFrequency(frequency: number) {
		if (!this.osc || !this.ctx) return;
		this.osc.frequency.setTargetAtTime(frequency, this.ctx.currentTime, 0.01);
	}

	stop() {
		if (!this.osc || !this.gain || !this.ctx) return;

		const osc = this.osc;
		const gain = this.gain;
		const ctx = this.ctx;

		// Ramp down instead of snapping to avoid a click at the end of the tone. These
		// nodes are detached from `this` immediately, so a follow-up start() never has
		// to wait on (or collide with) this fade-out.
		const now = ctx.currentTime;
		gain.gain.setValueAtTime(gain.gain.value, now);
		gain.gain.linearRampToValueAtTime(0, now + 0.4);
		osc.stop(now + 0.41);

		this.osc = null;
		this.gain = null;
		this.fadingOsc = osc;
		osc.addEventListener('ended', () => {
			if (this.fadingOsc === osc) this.fadingOsc = null;
		});
	}
}
