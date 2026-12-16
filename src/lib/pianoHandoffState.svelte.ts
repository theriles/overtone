// One piano, shared across PitchSpace, Scales, and ScaleExplorer. Each of
// those sections writes its own current piano props into this store as its
// own local scroll math changes; +page.svelte reads whichever section is
// active and renders a single <PianoKeys> instance positioned over that
// section's slot. This is what makes the keyboard read as one continuous
// object across section boundaries instead of a fresh component per
// section — the same reason Wave is a single shared instance rather than
// one per section.
export type PianoKey = {
	name: string;
	opacity: number;
	emphasis?: 'member' | 'root';
	// When present, emphasis applies only to this key's offset from the leftmost A.
	semitone?: number;
};
export type PianoStep = { fromSemitone: number; toSemitone: number; label: string };

export type PianoSnapshot = {
	keys: PianoKey[];
	octaves: number;
	heightScale: number;
	octaveNumberBase?: number;
	octaveNumberOpacity: number;
	flatsOpacity: number;
	steps: PianoStep[];
	playingSemitone: number;
	opacity: number;
};

function emptySnapshot(): PianoSnapshot {
	return {
		keys: [],
		octaves: 1,
		heightScale: 1,
		octaveNumberBase: undefined,
		octaveNumberOpacity: 0,
		flatsOpacity: 0,
		steps: [],
		playingSemitone: -1,
		opacity: 0
	};
}

const snapshots = $state({
	pitchSpace: emptySnapshot(),
	scales: emptySnapshot(),
	explorer: emptySnapshot()
});

export const pianoHandoffState = {
	get pitchSpace() {
		return snapshots.pitchSpace;
	},
	get scales() {
		return snapshots.scales;
	},
	get explorer() {
		return snapshots.explorer;
	},
	setPitchSpace(snap: PianoSnapshot) {
		snapshots.pitchSpace = snap;
	},
	setScales(snap: PianoSnapshot) {
		snapshots.scales = snap;
	},
	setExplorer(snap: PianoSnapshot) {
		snapshots.explorer = snap;
	}
};
