import {
	FileCode,
	FileImage,
	FileText,
	Globe,
	NotebookText,
} from "@lucide/svelte";
import type { DocumentKind } from "@yaa/contracts/kb";

// The icon a document of each kind shows beside its title.
export const kindIcon = (kind: DocumentKind) =>
	({
		markdown: FileCode,
		text: NotebookText,
		html: Globe,
		pdf: FileText,
		image: FileImage,
	})[kind];
