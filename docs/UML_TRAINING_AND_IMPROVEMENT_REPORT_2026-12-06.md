# UML Training Review and Practical Improvement Plan

Date: 6 December 2026  
Repository reviewed: `Primesupa/Primesupaai`, branch `main`  
Reviewed head before this report: `e18de0d888d60afe796d205c907e6f3b6ccf644a`

## Executive assessment

Primesupa already has a meaningful UML teaching foundation: a detailed system prompt, a curated Markdown knowledge base, a callable static PlantUML validator, owner-scoped PlantUML saving, an authenticated render endpoint, SVG/PNG export, and address-book examples with traceability. The strongest existing material is `knowledge/uml-modeling-workflow.md`, which describes requirements-first modelling and correctly distinguishes include from extend, multiplicities, composition, activity from state machines, and syntax validation from semantic review.

The main architectural limitation is not a lack of diagram vocabulary. It is the gap between a language model's proposed text and a formally checked, connected model. Today, the validator is deliberately a conservative regular-expression/static checker. Kroki rendering can establish that a renderer accepted the source, but neither check proves that the diagram is faithful to the requirements or consistent with the other views. There is no typed UML intermediate representation, formal requirement-to-element trace graph, full UML metamodel conformance check, or automated cross-diagram semantic checker.

**Recommendation:** retain Gemini plus curated knowledge and bounded tools. Improve the pipeline incrementally: requirements ledger → explicit assumptions and glossary → diagram-specific model → static checks → parser-backed rendering → cross-view review → human approval. Do not describe this as foundation-model weight fine-tuning; no such training pipeline exists in this repository.

## 1. Architecture findings

### Active runtime path

The active implementation is under `backend/src/main/java/studio/uml`. The similarly named `devharness.uml` package is a parallel/legacy support package; the architecture document correctly warns not to assume its classes are on the deployed chat path.

1. The browser sends the message, bounded history and attachments to `ChatServer`.
2. `ChatServer` authenticates and validates the request, composes the core prompt with Markdown files under `knowledge/`, and creates the request's tool registry.
3. `GeminiClient` sends the prompt, history and allow-listed Gemini function declarations. Its tool loop is bounded and preserves Gemini's original function-call content while adding function responses.
4. `AgentToolRegistry` declares and executes approved tools. UML's callable tool is `validate_uml`; the registry validates its required source argument and returns structured validity, errors and warnings.
5. When a complete PlantUML fenced block is present, `GenerateUmlTool` applies `UmlSourceValidator` and persists the source through `WorkspaceService` in the authenticated owner's workspace.
6. The browser calls the authenticated `/api/uml/render` route. `UmlDiagramRenderer` revalidates the source, accepts SVG or PNG only, posts plain text to Kroki, applies time and response-size limits, checks the returned media signature and returns image bytes.
7. The frontend displays a preview and exposes zoom/fit and source/image export controls.

### Component status

| Component | Implemented now | Boundary or gap |
|---|---|---|
| `ChatServer` | Prompt assembly, bounded knowledge loading, chat orchestration, auth, save and render routes | Large orchestration class; knowledge is concatenated into a fixed context budget rather than retrieved per task |
| `AgentToolRegistry` | Allow-listed function schemas, argument checks, structured tool responses, `validate_uml` | No dedicated requirements extraction, glossary, traceability or model-comparison tool |
| `GeminiClient` | Gemini generate-content transport, bounded native function-call loop, tool response continuation | Model output remains free-form text; no typed UML model contract |
| `UmlDomainGuard` | Active compatibility guard does not block ordinary non-empty general-assistant requests | Legacy `devharness.uml.UmlDomainGuard` is a different UML-only gate; avoid wiring it into the active general assistant |
| `GenerateUmlTool` | Validates and saves PlantUML source | Static validation only; save is not parser validation or semantic approval |
| `UmlSourceValidator` | Wrapper markers, size, blocked include/import, duplicate aliases and use-case include/extend endpoint checks | Regex-based, not a PlantUML parser; limited alias/reference and semantic coverage |
| `UmlDiagramRenderer` | Authenticated server render workflow, Kroki, SVG/PNG validation and bounded output | Public service receives source; renderer acceptance is not UML correctness; no offline/local renderer fallback |
| `WorkspaceService` | Owner-scoped source storage | Export/version history and model-level metadata are not a full diagram project format |
| `knowledge/*.md` | Curated foundations, requirements/use cases, diagram catalogue, behavioural views, recipes, workflow and review exercises | Static context assembly; no retrieval ranking, citations per lesson, versioned source provenance or learner progress model |
| Frontend | Inline preview, zoom/fit, SVG/PNG and source download | No structured multi-view workspace with requirement trace navigation or side-by-side consistency review |

### Important validation distinction

The product has three different levels which must remain visibly distinct:

- **Static source checks:** quick deterministic checks implemented by `UmlSourceValidator`. A pass means only that the implemented checks did not find a problem.
- **Parser/render check:** Kroki/PlantUML accepted the submitted syntax and returned an image. This is stronger syntax evidence, but is not a semantic check.
- **Model review:** a person or a future semantic checker compares the diagram to requirements, business rules, assumptions, and the other views. This is where correctness and consistency are judged.

The UI and assistant should never collapse these levels into a single “UML valid” claim.

## 2. UML curriculum: what the assistant should teach

### Requirements elicitation

Begin with the problem, not the diagram. Record system purpose, stakeholders, operating context, external systems, constraints, scope exclusions, functional requirements, quality requirements, business rules and assumptions. Separate explicit facts from inferences and unknowns. Convert vague qualities such as “fast”, “secure” and “easy” into measurable questions; do not invent targets.

For each requirement, keep a stable ID, concise statement, source, priority, acceptance condition and affected model views. Ask targeted questions only when an unknown materially changes actors, ownership, multiplicity, lifecycle or architecture.

### Actors, stakeholders and system boundary

A stakeholder is affected by or interested in the system. An actor is an external role or external system that directly interacts with the system under study. Put actors outside a named system boundary and user goals inside. Internal databases, screens, services and modules are not actors unless the boundary is deliberately drawn around a smaller subsystem. Use actor generalisation only when a specialised role inherits the general role's interactions.

### Use-case diagrams and narratives

A use case expresses an actor's goal and observable value, not a button, page or CRUD implementation detail. Associate actors with goals and keep the system boundary clear.

- `<<include>>`: mandatory reused behaviour. The dashed arrow points from the including/base use case to the included use case.
- `<<extend>>`: conditional or optional behaviour inserted into a complete base use case at a named extension point. The dashed arrow points from the extending use case to the base use case. State the condition; it does not mean “happens later”.
- Actor generalisation expresses a specialised role inheriting the general role's interactions.

Teach narratives with: name/goal, primary and supporting actors, trigger, preconditions, main success scenario, alternate and exception flows, postconditions, business rules and relevant quality constraints. A diagram is a scope map, not a substitute for these narratives.

### Class diagrams

Identify domain concepts by identity, lifecycle, responsibility and rules. Do not promote every noun into a class. Teach visibility (`+` public, `-` private, `#` protected, `~` package), attributes such as `-email: EmailAddress`, and operations such as `+addContact(contact: Contact): void`. Distinguish attributes from associations and operations from data fields. Separate conceptual analysis models from implementation design models.

Teach association, dependency, generalisation, aggregation and composition as different semantics. Composition means strong whole-part ownership and lifecycle dependency; aggregation is weak/shared whole-part and should be used sparingly. Put multiplicities at both association ends and derive them from rules: `1`, `0..1`, `0..*` or `*`, `1..*`, and bounded ranges such as `2..5`. Explain the “per one instance at the opposite end” interpretation and make students justify each end.

### Behavioural diagrams

- **Sequence:** one scenario's interaction over time. Lifelines are participants; time moves down. Use `alt`, `opt`, `loop` and `par` only for actual alternatives, optional behaviour, repetition and concurrency. Messages should correspond to plausible responsibilities.
- **Activity:** workflow/control flow with initial/final nodes, actions, guarded decisions, merges, and fork/join for genuine concurrency. Give every decision branch a guard; use swimlanes for responsibility.
- **State machine:** lifecycle of one entity or classifier. Model meaningful persistent states, triggering events, guards and effects. A state is a condition, not an action; do not use a state machine as a generic flowchart.

### Architecture and organisation diagrams

- **Component:** software modules, provided/required interfaces and dependencies.
- **Deployment:** runtime nodes/devices/execution environments, deployed artifacts and communication paths. Only show known infrastructure or clearly marked assumptions.
- **Package:** logical grouping and package dependencies. Avoid cycles and keep dependencies compatible with class and component views.
- **Object:** a snapshot of instances and links.
- **Communication, interaction overview and timing:** use when object collaboration, orchestration among interactions, or time-dependent state/value changes are the actual question.
- **Composite structure and profile:** advanced views for internal parts/ports and UML extension mechanisms.

Do not force every project to use every diagram. Each view must answer a distinct question at a consistent abstraction level.

## 3. Natural language to consistent models

Use this repeatable pipeline:

1. Parse the brief into explicit requirements, inferred statements, unknowns, constraints and out-of-scope items.
2. Build a glossary and a system context/boundary description.
3. Identify stakeholders, external actor roles and external systems.
4. Extract actor goals and create the use-case scope map.
5. Write narratives for important or ambiguous goals, including alternate flows.
6. Build a conceptual class model from identities, responsibilities, ownership and business rules.
7. Derive both multiplicities from the rules; label unresolved multiplicities as questions rather than guesses.
8. Select critical scenarios and derive sequence and/or activity diagrams.
9. Add state machines only for entities with meaningful lifecycles.
10. Add package, component and deployment views only when architecture evidence exists.
11. Cross-check names, operations, constraints, actors, states, messages and dependencies across all views.
12. Run static checks, parser/render checks and a separate requirements review. Present assumptions and unresolved questions with the result.

A trace matrix should link requirement IDs to use cases, narrative steps, classes/operations, interactions, acceptance tests and diagram files. A sequence message should map to a plausible operation; a state transition should be justified by a business rule; activity branches should agree with use-case alternatives.

## 4. PlantUML generation, rendering and export

PlantUML is a good default for source-controlled UML because diagrams are text, diffable and reproducible. Generation should use complete `@startuml` / `@enduml` blocks, stable unique aliases, quoted labels containing spaces, explicit multiplicities, declared endpoints, readable layout and meaningful relation labels. Prefer notes for constraints that do not fit a relationship. Keep examples minimal and build up complexity progressively.

Current application behaviour already supports saving validated source and rendering PNG/SVG through Kroki. The render path uses POST plain-text source and validates the returned type. It also exposes a meaningful privacy warning: source is sent to a public third-party rendering service. Never send confidential diagrams without an informed choice.

Suggested improvements, in priority order:

1. Make validation levels explicit in the API response and UI: static checks, parser accepted, semantic review pending.
2. Add a parser-backed validation stage using the existing PlantUML/Kroki integration; cache the parser result against a source hash to avoid repeated external calls.
3. Offer an opt-in self-hosted Kroki/PlantUML endpoint for private diagrams. Keep public rendering clearly disclosed as the default only if that is the user's choice.
4. Preserve source, rendered artifact metadata, format, validation report and a source hash together in a diagram record; keep owner isolation.
5. Add a multi-diagram workspace with stable requirement IDs and cross-view navigation.
6. Add export options for source and SVG/PNG now; later add a project bundle (source plus traceability and metadata). Do not promise PDF export until implemented and tested.

## 5. Common errors and teaching strategy

Frequent errors include: stakeholder mistaken for actor; internal service outside the system boundary; screen or button modelled as a goal; reversed include/extend; extend without a condition or extension point; guessed multiplicities; every noun turned into a class; attribute confused with entity; composition used for shared parts; inheritance used only for code reuse; state machine confused with workflow; sequence message sent to an implausible receiver; fork/join used for alternatives; architecture invented from a vague brief; and render success presented as semantic proof.

For beginners, use a small repeatable lesson: purpose → symbol/notation → complete small example → explain each decision → common mistake → short exercise → self-check. Introduce one concept at a time, ask learners to justify relationships and multiplicities, and show alternative valid models where requirements are incomplete. Keep the first useful model concise and label assumptions.

## 6. Address-book example review

The repository includes use-case, class/domain, sequence, activity and lifecycle PlantUML files, a scenario and a traceability note. The documented requirements constrain the model: one book can be open at a time, and unsaved changes prompt before close, opening another book or quitting. Do not silently add accounts, synchronisation, cloud storage or a database technology.

A defensible model includes an external Address Book User, goal-level use cases (create/open/save/save-as/close/quit/manage contacts/sort/print), a conditional save-changes extension when the current book is modified, and a current-book reference with multiplicity `0..1`. Composition from AddressBook to Contact is justified only while contact lifecycle is exclusively owned by that book. If contacts can be shared or survive independently, replace composition with an association. Keep the class model free of unsupported email/phone fields unless the brief explicitly requires them; keep derived behaviour such as a mailing label as an operation only if its responsibility is supported by the requirements. This is a useful teaching example because it demonstrates how a requirement change affects multiplicity, ownership and multiple diagrams.

## 7. Tests and quality gates

Existing tests cover the tool allow-list, static validator behaviour, duplicate aliases, use-case relation endpoints, import rejection, workspace ownership, renderer response checks and the frontend. The GitHub Actions workflow runs Node syntax/browser checks and Maven `clean verify` on Java 17.

Recommended next test layers:

- Validator unit tests for every supported PlantUML construct and each rejected unsafe directive.
- Golden parser/render tests for the address-book examples, run against a pinned local PlantUML/Kroki-compatible parser in CI rather than relying solely on a public service.
- Requirement-to-diagram trace coverage tests that fail on orphan requirement IDs or references to unknown diagram elements.
- Cross-view consistency fixtures: class operation referenced by sequence message; lifecycle transition backed by a business rule; actor goal covered by a use-case narrative.
- Security tests for owner isolation, source-size limits, renderer timeouts, output-size limits and public-render privacy configuration.
- Visual regression snapshots at representative zoom and viewport sizes, while keeping source text as the canonical artifact.

Do not add a large UML metamodel dependency or a new rendering service until the typed model and test contract are agreed. Keep the existing dependency-light Java architecture.

## 8. Prioritised practical roadmap

| Priority | Work | Acceptance evidence |
|---|---|---|
| P0 | Label validation levels accurately in API/UI and assistant wording | Tests prove static pass cannot be described as parser/semantic pass |
| P0 | Add pinned parser-backed CI validation for all checked-in `.puml` examples | CI fails on a deliberately malformed fixture and passes on repository examples |
| P1 | Introduce a structured requirements ledger and glossary format | Stable IDs, explicit/inferred/unknown labels and trace links |
| P1 | Add traceability checks between requirements, use cases, class responsibilities and scenarios | Fixtures detect missing and dangling references |
| P1 | Add cross-view semantic review prompts and structured review output | Consistency checklist with evidence and unresolved conflicts |
| P2 | Store diagram versions and validation metadata per owner | Ownership tests and source-hash/version tests |
| P2 | Add a multi-diagram workspace and trace navigation | Browser tests for navigation, source editing and export |
| P2 | Add configurable private renderer support | Integration tests prove source is routed only to configured endpoint |
| P3 | Consider a typed UML intermediate representation and OMG metamodel/XMI export | Metamodel conformance tests and explicit supported-subset statement |

## 9. Research sources

Primary and implementation references consulted:

- OMG, **Unified Modeling Language (UML) 2.5.1**, formal specification page and normative PDF: https://www.omg.org/spec/UML/2.5.1/About-UML and https://www.omg.org/spec/UML/2.5.1/PDF
- OMG, **UML 2.5.1 machine-readable files**, including abstract syntax and diagram interchange metamodel XMI: https://www.omg.org/spec/UML/machine-readable
- PlantUML official project and language reference: https://plantuml.com/ and https://github.com/plantuml/plantuml
- PlantUML licensing notes, relevant before bundling or redistributing a renderer: https://github.com/plantuml/plantuml/blob/master/LICENSES.md
- Mermaid official syntax reference: https://mermaid.js.org/intro/syntax-reference
- Mermaid sequence and state diagram references: https://mermaid.js.org/syntax/sequenceDiagram.html and https://mermaid.js.org/syntax/stateDiagram.html
- Mermaid open-source implementation and architecture notes: https://github.com/mermaid-js/mermaid
- Kroki documentation, supported diagram engines and HTTP rendering API: https://docs.kroki.io/ and https://docs.kroki.io/kroki/setup/usage/
- diagrams.net/draw.io source and licensing information: https://github.com/jgraph/drawio
- diagrams.net example diagram repository: https://github.com/jgraph/drawio-diagrams

### Tool comparison and implications

| Tool | Strength | Best fit for Primesupa |
|---|---|---|
| PlantUML | UML-oriented textual DSL, broad UML diagram coverage, source control and deterministic regeneration | Keep as canonical UML source format |
| Mermaid | Markdown-friendly, broad diagram family, convenient for documentation and lightweight sequence/state/flow views | Optional alternative for non-UML explanatory diagrams; do not silently treat every Mermaid flowchart as a UML activity diagram |
| Kroki | One HTTP interface for text-to-image renderers including PlantUML and Mermaid; supports POST plain text | Existing integration is appropriate, but public source disclosure and parser/render distinction must remain explicit |
| diagrams.net | Browser visual editor, editable graphical diagrams and templates | Useful optional manual editing/export workflow; not a replacement for canonical text-based UML or automated semantic validation |

## 10. Scope and evidence boundaries

This report documents the source tree and tests as inspected on 6 December 2026. The latest repository commit before this report was `e18de0d`; its Java build workflow was already green. The live Render service was configured for `main`, with auto-deploy after checks pass, and its latest deployment was live at the inspected revision. The report commit will trigger the same CI/deploy pipeline; its result must be checked separately.

No foundation-model weights were trained or fine-tuned. No secrets or environment-variable values are included here. No new runtime dependency, schema migration, auth change or destructive data operation is part of this documentation-only improvement.
