# Teacher brief — UML specialist extension

The supplied DevHarness material describes a Java chatbot backed by an LLM (OpenRouter), tool calling, workspace file tools, persistent JSON memory, conversation context/compaction, and optional sub-agent delegation.

The requested extension is an assistant specialised exclusively in UML:
- explain UML concepts and diagram types;
- analyse system descriptions and identify actors, classes, attributes, methods and relationships;
- generate and analyse PlantUML;
- reject unrelated questions;
- enforce the domain in Java code, not only through a system prompt;
- create `UmlDomainGuard.java` with `isAllowed(String userMessage)`;
- add a UML system prompt and a `GenerateUmlTool.java`;
- save generated diagrams as `.puml` files;
- provide tests, example diagrams, screenshots and architecture documentation.

The provided address-book mini-project is retained as a modelling exercise: contacts, address books, CRUD, sorting, mailing labels, open/save/save-as/close/quit, one open book at a time, and prompting to save unsaved changes. Model it with use-case, domain/class, activity, system-sequence, design-sequence, package, component and deployment diagrams as required by the course.

Reference source archives are supplied separately by the user; this repository's initial implementation is a clean Java 17 foundation based on the described architecture.