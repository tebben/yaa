# 0064 Agent questions one step at a time

Status: decided, 2026-11-29.

Context: the chat showed every field of an agent question at once, with radio buttons, and dropped what the agents said about them. Claude Code's adapter sends several questions as one elicitation: the question itself is in each field's `description`, each option has a description, and every choice is followed by a free-text field named `<field>_custom`, titled "Other". Copilot CLI sends the question as the field's title. All of this was lost or shown as separate fields.

Decision:
- **Fields keep their descriptions**, and so do options. A choice and the text field named after it with `_custom` become one field with an `other` row, as the adapter's own comment describes the pair; it is core's normalization, so the chat sees one question. Rejected: showing the companion as its own step.
- **One step per field**, with a stepper, Back, Next and Skip all. The step is kept with the other answers in the chat's view state. Rejected: a form with every field, which gives no sense of how many questions are left.
- **Keys.** A question takes the keyboard when it arrives unless the prompt has text in it, since a digit would then be taken for an answer. Number keys pick and focus, Enter goes on, and the panel's list keys move between options.
- **Options are rows, not chips**, as in Copilot and Claude Code: a description needs room.

Consequences: an agent's own wording stays in the transcript only as "Answered: ..." with the labels chosen. The step and the answers live in the view, so a question reopened after a restart is shown answered, not mid-way.
