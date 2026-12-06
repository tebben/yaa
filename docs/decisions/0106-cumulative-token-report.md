# 0106 A provider can report its session so far, not the turn

Status: decided, 2026-12-06. Adds to `0104-token-buckets.md`.

Context: the usage of companion-parent showed about $1,200 for 97 Copilot CLI turns. Copilot CLI's `turn.end` tokens grow from turn to turn in a chat and never drop: in the dev database, one chat's input read 3,297,877, 4,026,373 and 4,630,813 at three turns in a row, and none of the 5 Copilot CLI chats has a turn below the one before. They count the session so far, though ACP says the usage of a response is the turn's. Summing them counted a chat's first tokens once per later turn: the two Opus chats held 74.8 million cache reads, and 2.76 billion were summed. Claude Code and Antigravity chats do drop between turns, so their reports are per turn. 0104's check of whether a total holds every token once looked at one turn, so it missed this.

Decision:
- A provider declares `tokenReport.cumulative` (default false) when its report of a turn counts the session so far. Copilot CLI sets it.
- Core takes each bucket of the chat's previous `turn.end` with tokens out of the turn's report before it maps the buckets (0104). The first turn of a chat keeps its whole report.
- A bucket that comes out negative, because the agent's counter restarted, counts no tokens for that turn, as any report short of its own parts does. The next turn is taken from it, so one turn is lost per restart. Not verified: whether Copilot CLI's counter restarts when yaa resumes a chat.
- Done from the chat's events when the work ends, so there is nothing to store and the usage table keeps its meaning. Rows recorded before this change hold the session totals and stay wrong; there is no backfill (`no users yet`).

Consequences: a new provider is also checked for whether its reports grow within a chat. Reading Copilot CLI's own session files, which hold the model and tokens of every request, including the model behind `Auto`, is `0107-provider-reads-its-own-usage.md`; this delta stays as the fallback when that record is missing.
