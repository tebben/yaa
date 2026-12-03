<script lang="ts">
import Lightbulb from "@lucide/svelte/icons/lightbulb";
import MessageCircle from "@lucide/svelte/icons/message-circle";
import MessageCircleQuestion from "@lucide/svelte/icons/message-circle-question-mark";
import OctagonAlert from "@lucide/svelte/icons/octagon-alert";
import type { Annotation } from "@yaa/contracts/annotations";
import { Icon } from "@yaa/ui";

// What kind of annotation it is: a finding's weight, a reviewer's comment, or
// the user's note or question.
let { annotation }: { annotation: Annotation } = $props();
const kind = $derived.by(() => {
	if (annotation.finding?.weight === "must") {
		return { icon: OctagonAlert, name: "Must", tone: "must" };
	}
	if (annotation.finding !== undefined) {
		return { icon: Lightbulb, name: "Could", tone: "could" };
	}
	if (annotation.author.kind === "reviewer") {
		return { icon: MessageCircle, name: "Reviewer's comment", tone: "other" };
	}
	return { icon: MessageCircleQuestion, name: "Your note", tone: "other" };
});
</script>

<span class={["weight", kind.tone]} title={kind.name}>
	<Icon icon={kind.icon} class="size-3.5" />
</span>

<style>
.weight {
	display: inline-flex;
	flex: none;
	align-items: center;
}

.must {
	color: var(--color-state-error);
}

.could {
	color: var(--color-state-attention);
}

.other {
	color: var(--color-text-muted);
}
</style>
