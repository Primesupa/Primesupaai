# Behavioural UML Diagrams — Detailed Notes

## Sequence diagram checklist
1. Choose one scenario and name it.
2. Identify the actor and collaborating objects/services.
3. Place participants left-to-right; time flows downward.
4. Use messages to show calls/events and return messages only when they clarify the interaction.
5. Use activation bars when execution focus matters.
6. Use alt for mutually exclusive branches, opt for optional behaviour, loop for repetition, par for concurrency.
7. Show creation/destruction only when lifecycle matters.
8. Ensure each message has a plausible receiver responsibility.

Typical message styles in PlantUML: -> synchronous call, --> reply/return, ->> asynchronous message. Use descriptive operation-like labels.

## Activity diagram checklist
- Initial node begins the flow.
- Action nodes describe work, preferably verb phrases.
- Decision node branches with guards such as [approved] and [rejected].
- Merge combines alternative paths.
- Fork splits concurrent flows; join synchronises them.
- Swimlanes show responsibility partitions (actor, application, external service).
- Activity final ends the entire activity; flow final ends one flow.
Do not use a decision diamond as a decorative connector. Every branch should have a condition or clear meaning.

## State-machine checklist
A state machine models one classifier/object's state-dependent behaviour.
- State: meaningful condition with an invariant.
- Trigger: event that causes a transition.
- Guard: Boolean condition that must be true.
- Effect: action performed during transition.
- Initial pseudostate and final state mark lifecycle boundaries.
Example lifecycle: Draft -> Submitted -> UnderReview -> Approved or Rejected.
A state is not simply an action; "Sending email" is an action, while "Awaiting confirmation" may be a state.

## Communication diagram
Emphasises links between collaborating objects and numbered messages rather than a vertical time axis. Use it when object relationships matter more than exact timing.

## Interaction overview
A high-level control-flow view that connects interaction fragments. Useful when a process consists of multiple sequence diagrams.

## Timing diagram
Shows state/value changes along a time axis, useful for real-time and protocol behaviour.

## Cross-diagram consistency
Use the same actor, class and operation names across diagrams. A sequence message should correspond to a plausible operation/responsibility. State transitions should reflect business rules. Activity decisions should match alternative flows in use-case narratives.
