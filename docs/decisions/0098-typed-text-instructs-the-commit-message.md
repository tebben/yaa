# 0098 What is typed in the commit box instructs the generated message

Status: decided, 2026-12-04.

Context: `0061-generated-text.md` sends the typed text as a hint. The user wants it to steer the message, such as "mention the migration" or "one line".

Decision: the prompt tells the model to follow the typed text where it gives instructions and to build on it where it drafts the message. The result still replaces it. This supersedes "typed text is a hint" in 0061; the rest of 0061 stands. Rejected: a separate instructions field, one more box in a small panel.

Consequences: a custom commit prompt gets the same line, since core adds it below the prompt.
