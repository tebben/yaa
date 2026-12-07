import BookOpen from "@lucide/svelte/icons/book-open";
import File from "@lucide/svelte/icons/file";
import FileCode from "@lucide/svelte/icons/file-code";
import FileText from "@lucide/svelte/icons/file-text";
import Film from "@lucide/svelte/icons/film";
import Globe from "@lucide/svelte/icons/globe";
import Image from "@lucide/svelte/icons/image";
import Workflow from "@lucide/svelte/icons/workflow";
import type { ArtifactKind } from "@yaa/contracts/artifacts";

export const artifactIcons: Record<ArtifactKind, typeof File> = {
	page: Globe,
	image: Image,
	video: Film,
	pdf: BookOpen,
	markdown: FileText,
	diagram: Workflow,
	text: FileCode,
	other: File,
};

// What the user reads an artifact's kind as.
export const artifactKindLabel: Record<ArtifactKind, string> = {
	page: "Page",
	image: "Image",
	video: "Video",
	pdf: "PDF",
	markdown: "Document",
	diagram: "Diagram",
	text: "Text",
	other: "File",
};
