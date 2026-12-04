// The buttons the composer shows for the pickers: one each, but the effort
// belongs to the model's button, when there is a model to join.
export const pickerButtons = <Picker extends { category: string }>(
	pickers: readonly Picker[],
) => {
	const effort = pickers.find(({ category }) => category === "thought_level");
	const joins = pickers.some(({ category }) => category === "model");
	return pickers
		.filter((picker) => !(joins && picker === effort))
		.map((picker) => ({
			picker,
			effort: picker.category === "model" ? effort : undefined,
		}));
};
