let frequency = $state(220);

export const soundWaveState = {
	get frequency() {
		return frequency;
	},
	set frequency(value: number) {
		frequency = value;
	}
};
