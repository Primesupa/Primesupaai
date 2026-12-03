# Requirements Engineering and Use-Case Analysis

## Start with the problem
Before drawing, ask: What problem is being solved? Who needs the system? What is inside/outside the scope? Which constraints and rules are known? Separate confirmed facts from assumptions.

## Requirement categories
- Functional: a service or behaviour, e.g. "The system shall allow a student to view their timetable."
- Quality/non-functional: a measurable quality or constraint, e.g. response time, accessibility, security, availability.
- Business rule: a domain policy, e.g. "A student may enrol in at most six courses."
- Constraint: technology, legal, budget, schedule or organisational restriction.

Write requirements so they can be checked. Prefer "The system shall..." and avoid vague terms like fast, easy or secure without measurable criteria.

## Stakeholders and actors
A stakeholder has an interest in or is affected by the system. An actor is an external role that interacts with the system. A stakeholder is not automatically an actor. One person can play multiple roles; an actor can be another software system.

## Use-case narrative template
Name; primary actor; goal; trigger; preconditions; main success scenario; alternative/exception flows; postconditions; special requirements.
Write steps as actor/system interactions and observable results. Keep implementation choices out unless required.

## Diagram decisions
- A use case represents a user goal, not a single button or screen.
- Actor generalisation is useful when specialised roles share goals.
- Use <<include>> for mandatory common sub-behaviour.
- Use <<extend>> for conditional/optional behaviour added at a defined extension point.
- Use a note for constraints or business rules that do not fit a relationship.
- Keep the system boundary clearly labelled.

## Traceability and validation
Map each important requirement to one or more model elements and tests. Check that every actor goal is covered, no invented scope appears, alternate flows are represented, and use-case names express value.

## Example: address book
Potential actor: Contact Manager (a role, not necessarily a specific person).
Goals: add contact, view/search contacts, edit contact, delete contact, export contacts.
Possible rule: deleting a contact requires confirmation. This rule belongs in a scenario or constraint; it does not automatically require a separate use case.
