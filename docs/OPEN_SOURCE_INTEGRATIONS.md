# Open-source integrations and attribution

This document records third-party projects used by Primesupa, how they are integrated, and the boundaries of each integration.

## miniPaint — image editing

- Project: [viliusle/miniPaint](https://github.com/viliusle/miniPaint)
- License: MIT
- Integration: Image Studio embeds the official upstream GitHub Pages application at [viliusle.github.io/miniPaint](https://viliusle.github.io/miniPaint/), as documented by the project's README.
- Capabilities include layers, selection, drawing, crop/resize/rotate, colour adjustments, filters and export formats.
- Image editing is performed in the browser. Primesupa does not receive the original image from the iframe. The user exports the edited result and then attaches that exported file to the chat if they want the AI to inspect it.
- This is an upstream-hosted integration, not a vendored or self-hosted copy. It needs an internet connection and depends on the upstream site remaining available. Do not claim that the editor's source is served from Primesupa.
- Upstream project: [README](https://github.com/viliusle/miniPaint#readme) · [MIT license](https://github.com/viliusle/miniPaint/blob/master/MIT-LICENSE.txt)

## KaTeX — mathematical notation

- Project: [KaTeX/KaTeX](https://github.com/KaTeX/KaTeX)
- License: MIT
- Integrated version: 0.19.1, pinned through jsDelivr.
- Used for rendering inline and display mathematics in assistant messages. It does not generate or verify mathematical answers; it only typesets the notation.
- Upstream project: [KaTeX](https://github.com/KaTeX/KaTeX) · [MIT license](https://github.com/KaTeX/KaTeX/blob/main/LICENSE)

## OSSU — computer-science curriculum

- Project: [ossu/computer-science](https://github.com/ossu/computer-science)
- License: MIT
- Integration: a short, original summary of the curriculum structure is included in `knowledge/open-source-learning-paths.md` and loaded only for relevant study-roadmap requests.
- Primesupa does not mirror course videos, textbooks or complete course materials. It directs learners to official course pages and notes that course availability and optional fees may change.
- Upstream project: [OSSU Computer Science](https://github.com/ossu/computer-science) · [MIT license](https://github.com/ossu/computer-science/blob/master/LICENSE)

## Not integrated yet

A full office-document editor (DOCX, XLSX and PDF) has not been added. Projects that require a separate server, substantial runtime services, or reciprocal licensing obligations need a separate architecture and license review before integration.
