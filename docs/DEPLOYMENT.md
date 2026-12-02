# Deployment notes

The current backend is a single-process Java HTTP server intended for local development and demonstration.

## Local
Set `OPENROUTER_API_KEY`, optionally set `OPENROUTER_MODEL`, `PORT` and `WORKSPACE_DIR`, then run the Maven commands in the root README.

## Before hosting publicly
- Deploy on a Java 17 runtime/container.
- Configure the API key as a platform secret, never as a committed file.
- Use persistent storage for generated `.puml` files.
- Add authentication, per-user storage isolation, rate limits, monitoring and TLS.
- Restrict allowed origins and add CSRF protections if cookie-based authentication is introduced.
- Do not expose the workspace directory as a public static directory.

A public deployment should not be enabled until these controls are implemented and reviewed.