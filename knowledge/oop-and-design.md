# Primesupa Knowledge Notes — OOP and Software Design

## Core OOP vocabulary
Class: a definition describing common state and behaviour.
Object: a concrete runtime instance of a class.
Attribute/field: data belonging to an object or class.
Method/operation: behaviour exposed by a class.
Constructor: initialises a new object.
Encapsulation: keep internal state controlled behind a public interface.
Abstraction: expose essential behaviour while hiding unnecessary detail.
Inheritance: derive a specialised type from a more general type; use when the subtype truly is-a supertype.
Polymorphism: the same operation/interface can have different implementations selected by the actual object type.
Interface: a contract describing operations a type promises to provide.

## Relationships
Association: objects know or work with one another.
Dependency: one element temporarily uses another; changes to supplier may affect client.
Generalisation/inheritance: specialised classifier inherits from general classifier.
Aggregation: weak whole-part relation; parts can survive independently.
Composition: strong whole-part ownership; part lifecycle belongs to the whole.
Do not choose relationship notation from English words alone. Ask about identity, ownership, sharing and lifecycle.

## SOLID principles
Single Responsibility: a module has one coherent reason to change.
Open/Closed: extend behaviour without repeatedly modifying stable code.
Liskov Substitution: subtypes must preserve expectations of the base type.
Interface Segregation: clients should not depend on methods they do not use.
Dependency Inversion: high-level policy depends on abstractions, not low-level details.

## Requirements engineering
Functional requirement: a capability or behaviour the system must provide.
Non-functional requirement: a quality or constraint, such as security, performance, accessibility or availability.
Stakeholder: person/group affected by or influencing the system.
Actor: external role interacting with the system in a use case.
Precondition: must be true before a use case starts.
Postcondition: guaranteed result after successful completion.
Alternative flow: valid variation or exception to the main scenario.
A good requirement is clear, testable, necessary and traceable.

## Design advice
Prefer high cohesion (related responsibilities together) and low coupling (few unnecessary dependencies).
Separate user interface, application coordination and domain rules when that separation helps maintainability.
Do not over-engineer small examples. Explain trade-offs and assumptions.
