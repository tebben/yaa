# 0043 Agents in settings

Status: decided, 2026-11-27; model servers and the page's rows decided 2026-12-15.

Context: nothing outside chat showed supported agents, their status or models. A separate model-provider list with API keys was considered for generated text and workflows. Later, local models (Ollama, LM Studio) were wanted for generated text and the knowledge base without an agent around them, and the page's cards changed size while loading and listed every model.

Decision:
- Models come from agent providers and from model servers: OpenAI-compatible servers the user adds by address on the Agents page. No server kinds; a server's key is kept in the OS keyring (`0088-os-keyring.md`). Core calls a server's `/models` and `/chat/completions` itself. Chats still run only on agents over ACP.
- The settings screen gets an Agents page. It is core's, with its own view in place of setting rows (`0048-settings-screen.md`): one row of fixed height per agent and per server, details under the row, no model list.
- Connected means a session opens: core opens one without a prompt and takes the models from it, as `0014-acp-coverage.md` found neither agent persists such a session. This also tells Copilot's sign-in state, which `0039-copilot-sign-in-state.md` leaves unknown until a session opens.
- Nothing is cached or checked at startup. A server's models and an agent's latest version are asked anew when the page or a picker opens.
- An agent is updated by its provider's command in a terminal, like sign-in, never by yaa in the background.

Rejected: no second list of model providers, stores no keys and calls no model API (the first choice), as local models for generated text and OCR needed an agent around them. A stored model list that goes stale when the agent or plan changes. Updating an agent inside yaa, where a global install meets permissions and PATH it cannot see. A fallback model for generated text.

Consequences: opening the page starts every installed agent, which takes a few seconds for Copilot. A model setting for generated text, a bot or a knowledge space picks from what these checks return.
