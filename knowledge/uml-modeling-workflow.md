# UML Modelling Workflow and Generation Playbook

## Requirements before diagrams
Restate the system purpose, users, external systems, context, constraints and out-of-scope items. Classify statements as functional requirements, measurable quality requirements, business rules, constraints or assumptions. Label assumptions explicitly. Turn vague terms such as "fast" and "secure" into questions about measurable criteria and policy; never invent numeric targets. Maintain traceability from each important requirement to model elements, scenarios and acceptance tests.

## Actors and system boundary
A stakeholder is affected by or interested in the system. An actor is an external role that directly interacts with it; not every stakeholder is an actor. Actors may be people, organisations or external systems. Name roles, put actors outside the boundary and goal-level use cases inside, and label the boundary. Internal services, databases and screens are not actors unless outside the system being modelled. Use actor generalisation only when a specialised role inherits interactions from a general role.

## Use-case diagrams and narratives
A use case is an actor goal with an observable result of value. Name it with a verb phrase, not a screen, click or database action. An association links an actor to a use case.
- <<include>> means the base use case always invokes required shared behaviour. Its dashed arrow points from the including use case to the included use case.
- <<extend>> adds optional or conditional behaviour to a complete base use case at a defined extension point. Its dashed arrow points from the extending use case to the base use case. State the condition; do not use extend to mean "happens later".
Write important narratives with: goal/name, primary and supporting actors, trigger, preconditions, numbered main success scenario, alternative/exception flows and branch points, postconditions, business rules and quality requirements. A use-case diagram is a scope map, not a workflow.

## Class diagrams
Start with domain concepts and responsibilities, not every noun. A class has meaningful identity, lifecycle, data or responsibility. Distinguish attributes, value types, events, actors and classes.
Visibility: + public, - private, # protected, ~ package. Attribute: -name: Type. Operation: +operation(parameter: Type): ReturnType. Mark interfaces and abstract classes where relevant. Keep conceptual analysis models separate from implementation models; do not add database columns, getters/setters or framework classes without reason.
Relationships: association is a structural link; dependency is use/ reliance; generalisation is a substitutable "is-a" relationship; aggregation is weak/shared whole-part with independent part lifecycle; composition is strong ownership with part lifecycle controlled by the whole. Use aggregation sparingly and never choose diamonds decoratively.
Multiplicity is written at each end and describes the number at that end per one instance at the opposite end: 1 exactly one, 0..1 optional, 0..* or * zero or more, 1..* one or more, 2..5 bounded range. Derive both ends from explicit business rules. Use role names and navigability only when useful.

## Other UML views
- Sequence: one scenario's time-ordered collaboration. Lifelines are participants; time moves down. Use alt, opt, loop and par only for alternatives, optional behaviour, repetition and concurrency. Messages should map to plausible receiver responsibilities.
- Activity: workflow/control flow with initial/final nodes, actions, guarded decisions, merges and genuine fork/join concurrency. Every decision branch needs a condition. Swimlanes partition responsibility.
- State machine: lifecycle of one entity/classifier. Model meaningful persistent states, trigger events, guards and effects. A state is a condition; an action is work. Do not use it as a generic process chart.
- Component: software modules, provided/required interfaces and dependencies.
- Deployment: runtime nodes/devices/execution environments, deployed artifacts and communication paths. Only include known infrastructure or labelled assumptions.
- Package: logical grouping and dependencies. Avoid cycles; dependencies should agree with class/component views.
- Object: instance snapshot. Communication: object links and numbered messages. Interaction overview: control flow between interactions. Timing: state/value changes on a time axis. Composite structure and profile are advanced views for internal parts/ports or UML extensions.
Do not force every project to have every diagram. Each view should answer a distinct question at a consistent abstraction level.

## Natural language to consistent models
1. Extract requirements and mark each explicit, inferred or unknown.
2. Define boundary, stakeholders, actor roles and external systems.
3. Extract actor goals and list use cases.
4. Write narratives for critical or ambiguous cases.
5. Build a conceptual class model from identities, rules and responsibilities.
6. Derive multiplicities from business rules; ask when missing.
7. Model critical scenarios with sequence/activity diagrams.
8. Add state machines for entities with meaningful lifecycles.
9. Add package/component/deployment views only after architecture is known.
10. Cross-check names, responsibilities, constraints and traceability across all views.
Maintain a glossary. A sequence message should match a plausible operation; a state transition should match a business rule; an activity alternative should match a use-case alternative. When requirements change, identify all affected views.

## PlantUML generation and validation
Generate one complete fenced plantuml block from @startuml through @enduml. Keep aliases stable and unique, quote labels with spaces, declare elements before references, use explicit multiplicities and meaningful relationship labels, and use notes for constraints that do not fit a relationship.
Before returning, check matching markers, declared aliases, valid relationship endpoints, arrow semantics, include/extend direction and conditions, both multiplicities, consistent class/operation/participant names, complete guards and alternatives, labelled assumptions and readability.
Distinguish validation levels: wrapper checks prove only bounded source and markers; parser/render success proves syntax was accepted; semantic review checks whether the model represents requirements. A rendered image is not proof of model correctness.

## Common errors
Confusing stakeholders with actors; placing internal elements outside the boundary; modelling screens as goals; reversing include/extend; omitting extension conditions; turning every noun into a class; confusing attributes with entities or classes with objects; guessing multiplicities; using composition for shared parts; using inheritance only for code reuse; confusing activity and state machines; implausible sequence messages; fork/join for alternatives; inventing architecture; assuming render success proves semantic correctness.

## Beginner teaching pattern
Explain purpose, define symbols, show one small complete example, explain each relationship, then provide a checklist or exercise. Introduce one concept at a time. Ask learners to justify actors, multiplicities and lifecycle ownership. When building a diagram, provide a useful first model with labelled assumptions; ask only for missing rules that materially change the model. Explain alternatives when requirements permit more than one valid model.

## Address-book exercise
Use examples/address-book/README.md as the requirements source. It states only one book can be open and unsaved changes prompt before close, opening another book or quitting. Do not invent accounts, synchronisation, cloud storage or database technology. A defensible model has an external Address Book User, goal use cases for create/open/save/save-as/close/quit/manage contacts/sort/print, an optional Save current changes extension when the book is modified, AddressBook composition of Contact only while ownership is exclusive, and a current-book reference with multiplicity 0..1. Reconsider composition if contacts may be shared or exist independently.
