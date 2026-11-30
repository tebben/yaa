export type Todo = { id: number; title: string; done: boolean };

const createTodos = () => {
	let all = $state<Todo[]>([
		{ id: 1, title: "Read the guide", done: true },
		{ id: 2, title: "Annotate a diff", done: false },
		{ id: 3, title: "Resolve a conflict", done: false },
	]);
	return {
		get all() {
			return all;
		},
		toggle(id: number) {
			all = all.map((todo) =>
				todo.id === id ? { ...todo, done: !todo.done } : todo,
			);
		},
	};
};

export const todos = createTodos();
