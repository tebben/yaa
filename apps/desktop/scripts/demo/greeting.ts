// The line of the demo's src/lib/greet.ts that its worktrees and teammate
// change in different ways, so merging them conflicts.
export const greeting = (word: string, end = "!") =>
	`return \`${word}, \${who}${end}\`;`;
