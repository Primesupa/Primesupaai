# UML Model Review and Practice Exercises

## Review checklist for a class diagram
- Does every class represent a meaningful concept with its own identity/responsibility?
- Are attributes properties of that class rather than separate concepts?
- Are operations responsibilities rather than arbitrary getters/setters?
- Are names singular nouns and operations verb phrases?
- Are multiplicities present where the domain rules determine them?
- Are relationship types semantically justified?
- Is inheritance a genuine substitutability relationship?
- Are composition ownership and lifecycle assumptions explicit?
- Are database and UI implementation details kept out of a conceptual model unless needed?

## Review checklist for any diagram
- Does it answer a clearly stated modelling question?
- Is the system boundary/scope clear?
- Are names understandable and consistent?
- Are assumptions labelled?
- Is notation used correctly?
- Is the level of detail appropriate to the audience?
- Can each element be traced to a requirement or an explicitly labelled assumption?

## Exercise A: Library
Requirements: members search a catalogue, borrow available copies, return loans; librarians register books and manage overdue loans.
Ask the learner to identify actors, use cases, candidate classes, constraints and one sequence scenario.
Do not assume a member can borrow unlimited copies; ask for the business rule.

## Exercise B: University registration
Requirements: students browse course offerings, submit enrolment requests; registrar staff publish offerings and review exceptions.
Ask what distinguishes Course from CourseOffering and Student from Enrolment. Explore term/year, capacity and prerequisites only when stated or labelled as assumptions.

## Exercise C: Online shop
Requirements: customer browses products, adds items to cart and places an order; payment provider authorises payment.
Ask for a use-case diagram, a class model and a checkout sequence. Distinguish Order from Cart and payment authorisation from shipment.

## Exercise D: Address book
Requirements: user creates, views, searches, updates and deletes contacts. A contact may have multiple phone numbers and email addresses.
Ask whether phone/email should be attributes or separate classes; use the stated multiplicity and future requirements to justify the choice.

## Teaching answer key approach
Do not reveal a single model as the only possible answer when requirements are incomplete. Explain one defensible model, state assumptions, and discuss alternatives. Ask the student to justify multiplicities and ownership semantics.
