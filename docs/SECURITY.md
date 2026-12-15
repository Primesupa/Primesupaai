# Security model

## Existing controls

- API keys are loaded server-side from environment variables and are not sent to the browser.
- Request bodies and message text have explicit size limits.
- PlantUML output is validated and written below the canonical workspace directory.
- No shell, terminal or arbitrary code execution endpoint is exposed.
- Static files are resolved beneath the configured frontend directory.
- Responses include baseline content-type, referrer and content-security headers.
- Web research results are bounded, HTTPS-filtered and labelled as untrusted source material.

## Important limitations

- The public chat endpoint does not currently require user authentication.
- There is no per-user data ownership or workspace isolation.
- Browser history is stored locally and is not a secure account store.
- In-memory protections do not provide reliable abuse prevention across multiple instances or restarts.
- Prompt instructions are not a security boundary. Retrieved pages and user attachments may contain prompt-injection attempts.
- Free-tier provider quota can be consumed by public traffic.

Do not use this public demo for confidential documents or sensitive personal information.

## Required before production multi-user use

- Add authentication and server-verified user identity.
- Authorize every conversation, attachment and workspace operation against that identity.
- Add shared rate limiting, request concurrency limits, quotas and abuse monitoring.
- Use persistent private storage with retention/deletion controls.
- Add audit logging without recording API keys or full private prompts.
- Keep tool capabilities allow-listed; require explicit confirmation for destructive or external side effects.
- Treat retrieved content and files as untrusted evidence and test prompt-injection scenarios.
- Review TLS, origin policy, CSRF protections and security headers at the deployed edge.


## AI identity controls
- Product identity questions are handled deterministically by `AssistantIdentity`, not left solely to probabilistic prompt compliance.
- Fleurbyte Engine is the branded application/service layer; do not misrepresent it as a foundation model trained by Fleurbyte.
- Third-party model and service processors remain disclosed in the public Privacy Notice.
- Prompt rules are not a complete prompt-injection defense. Keep tool execution allow-listed and validate arguments and outputs in application code.
