import {
	CircleDot,
	File,
	FileCode,
	FileImage,
	FileText,
	GitPullRequest,
	Globe,
	MessagesSquare,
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
		file: File,
		issue: CircleDot,
		request: GitPullRequest,
		message: MessagesSquare,
	})[kind];
