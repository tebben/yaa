import { createContext } from "svelte";

// The project whose overview dock a project panel is in. A getter, as props
// are read in closures.
export const [getPanelProject, setPanelProject] = createContext<() => string>();
