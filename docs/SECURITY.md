# Security model

- UML domain validation happens server-side before the LLM is called. Prompt instructions are additional guidance, not the only control.
- No shell/terminal execution endpoint is exposed.
- Generated files are written only below the configured workspace.
- User messages are size-limited.
- API keys are read from environment variables and must never be committed.
- The static client is served from the local frontend directory with a restrictive baseline Content Security Policy.

Before public deployment: add authentication, per-user workspaces, request rate limiting, CSRF/origin protections as appropriate, TLS, structured audit logs, and production-grade secret management. The current server is a local-development foundation, not yet a hardened multi-user public service.