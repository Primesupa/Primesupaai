# Image, Research and UML Workspace

Implemented as a connected extension of the existing vanilla JavaScript and Java workspace. No frontend framework or additional runtime dependency is introduced.

## Image Studio

Image Studio now uses the browser Canvas API instead of relying on a separately hosted miniPaint iframe. Images are decoded and edited locally. Source pixels are not sent to the application server until the user explicitly attaches the result and sends the chat message.

Supported actions:
- Open a local image or edit an image already attached to a chat message.
- Rotate in 90 degree steps, flip, and crop using free, square, 4:3, or 16:9 centre crop presets.
- Apply original, grayscale, sepia, warm, and invert looks.
- Adjust brightness, contrast, and saturation.
- Undo and redo recent edits, reset to the first loaded image, download PNG, or attach a JPEG copy directly to the composer.
- Keep the edited image visible in the pending attachment tray before sending.

The existing 3 MB input limit remains in place. Large images are downscaled to a maximum 1800 pixel edge for editing. The editor retains up to 20 image history states.

## Web research

The existing Tavily search integration now returns two coordinated outputs: bounded evidence context for Gemini and a structured list of source metadata for the UI.

Each source record contains a title, HTTPS URL, short preview, and optional publication date, relevance score, and favicon. The assistant response can cite numbered sources. Those citation markers link to source cards in a collapsed Sources section. Cards open the original page in a separate tab and use text nodes for retrieved content rather than injecting page HTML.

Source metadata is persisted with assistant messages in the existing MongoDB messages collection. No schema migration is required because the collection stores message documents. The chat API validates and bounds source metadata on write and restores it when a saved conversation is opened.

The source list is capped at six entries. Only HTTPS source and favicon URLs are retained. Titles, snippets, and dates are length limited.

## UML workspace

A PlantUML block in an assistant response now receives an inline preview card. The preview includes zoom out, zoom in, fit, current zoom percentage, SVG download, and PNG download controls. The PlantUML source continues to be saved through the existing owner-scoped workspace mechanism.

Rendering is performed by the Java backend through the Kroki PlantUML HTTP API using a plain text POST. The render endpoint:
- Requires an authenticated session, same-origin request, and the existing CSRF token.
- Accepts only complete PlantUML source with a 100 KB limit.
- Rejects local and remote include directives.
- Allows SVG and PNG output only.
- Bounds the returned image payload and validates its output signature.
- Does not accept arbitrary renderer URLs or arbitrary network destinations.

**Privacy note:** the current renderer is the public Kroki service. Diagram source is sent to that third-party service for rendering. The UI discloses this next to the preview. Do not include confidential data in diagrams rendered this way.

## Open source references reviewed

These references informed interaction and integration choices. The implementation does not copy their application code.

- TOAST UI Image Editor: https://github.com/nhn/tui.image-editor — broad browser editing workflow and familiar editing controls.
- Editx: https://github.com/amrelbialy/editx — framework agnostic editing model and command based undo/redo approach.
- PlantUML server documentation: https://plantuml.com/server — PlantUML output formats and rendering concepts.
- Kroki API documentation: https://docs.kroki.io/kroki/setup/usage/ — plain text POST rendering and SVG/PNG output.
- Tavily search result metadata: https://docs.tavily.com/documentation/api-reference/endpoint/search — title, URL, snippet, score, and extracted content handling.

## Verification coverage

Browser regression tests cover the direct image edit and attach flow, expandable research source previews and citation navigation, and the UML preview controls. Java unit tests cover PlantUML source validation, source size limits, and include directive rejection. The existing chat, account, attachment, and workspace persistence paths remain in use.
