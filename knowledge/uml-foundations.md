# Primesupa Knowledge Notes — UML Foundations

## What UML is
Unified Modeling Language (UML) is a standard visual modelling language for describing, specifying and documenting software-intensive systems. UML diagrams are views of a model; no single diagram tells the whole story. UML is not a programming language and does not prescribe one development process.

## Models and diagrams
A model is an abstraction of a system for a particular purpose. A diagram presents selected model elements. Structural diagrams describe relatively stable structure; behavioural diagrams describe behaviour over time or in response to events.

## Use-case diagrams
Purpose: show externally visible system services from an actor's perspective.
Actor: a role played by something outside the system boundary (person, organisation or external system).
Use case: a goal-oriented service that provides observable value to an actor.
System boundary: rectangle labelled with the system name; use cases inside, actors outside.
Association: communication link between actor and use case.
<<include>>: included behaviour is required whenever the base use case runs; arrow points to the included use case.
<<extend>>: extension adds conditional/optional behaviour to a base use case; arrow points to the base use case.
Generalisation: specialised actors/use cases inherit behaviour from a more general one.
Good practice: name use cases with verb phrases such as "Borrow Book"; avoid low-level UI clicks and implementation details.

## Class diagrams
A class represents a set of objects sharing features. Typical notation: class name, attributes and operations in compartments.
Visibility: + public, - private, # protected, ~ package.
Attribute pattern: visibility name : Type [multiplicity] = default.
Operation pattern: visibility operation(parameter : Type) : ReturnType.
Association: structural relationship between instances; label roles and multiplicities where useful.
Multiplicity: 1 exactly one; 0..1 optional one; * or 0..* zero or more; 1..* one or more; 2..5 bounded range.
Navigability: indicates which end can be navigated/known from the other end.
Generalisation: solid line with hollow triangle pointing to the parent/general class.
Dependency: dashed arrow from client to supplier; client depends on supplier.
Aggregation: hollow diamond at the whole end; weak/shared whole-part relationship, lifecycle independence.
Composition: filled diamond at the composite/whole end; strong ownership, parts generally cannot be shared and their lifecycle is tied to the whole.
Avoid inventing aggregation/composition when a plain association is more accurate.

## Sequence diagrams
Show interactions in time order. Participants are represented by lifelines; time flows top to bottom. Messages can be synchronous, asynchronous, replies, creation or destruction. Combined fragments include alt (alternatives), opt (optional), loop (repetition), par (parallel) and break. Keep a sequence diagram focused on one scenario and show meaningful system collaborations.

## Activity diagrams
Model workflows and control/data flow. Common nodes: initial, action, control flow, decision/merge, fork/join, activity final and flow final. Decision outgoing edges should have guards such as [valid] and [invalid]. A merge combines alternative paths; a join synchronises concurrent paths.

## State-machine diagrams
Model the lifecycle of one entity/object. A state is a condition during which an invariant holds. A transition is triggered by an event and may have a guard and effect: event [guard] / effect. Distinguish a lifecycle state machine from an activity workflow.

## Other diagrams
Object diagram: snapshot of instances and links at a moment.
Component diagram: software components and provided/required interfaces/dependencies.
Package diagram: grouping and dependencies between model elements.
Deployment diagram: runtime nodes/devices/execution environments and deployed artifacts.
Communication diagram: object links and numbered messages.
Timing diagram: state/value changes along a time axis.
Composite structure: internal parts, ports and connectors of a classifier.
Profile: UML extension using stereotypes, tagged values and constraints.

## Modelling workflow
1. Clarify system scope, stakeholders and goals.
2. Capture functional and non-functional requirements.
3. Identify actors and goal-level use cases.
4. Write main and alternative scenarios.
5. Extract candidate domain concepts; distinguish concepts from attributes.
6. Assign responsibilities and operations.
7. Define relationships and multiplicities from explicit business rules.
8. Create complementary behavioural diagrams for important scenarios/lifecycles.
9. Validate every model element against requirements; review ambiguity and consistency.

## Common errors
- Treating an actor as a person rather than an external role.
- Treating every user-interface button as a use case.
- Confusing include (required reuse) with extend (conditional extension).
- Putting foreign-key/database details into a conceptual domain class diagram without reason.
- Omitting multiplicities or making them contradict the stated rules.
- Using composition when a part can exist independently or be shared.
- Mixing class structure with object instances.
- Using a state machine to show a multi-actor business workflow.
