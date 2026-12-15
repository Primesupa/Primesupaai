# UML Diagram Catalog and PlantUML Patterns

Use the OMG UML 2.5.1 specification as the authority for UML meaning. PlantUML is a text-to-diagram implementation, not the definition of UML. Syntax and feature coverage differ by diagram family. Prefer the common patterns below and verify renderer support for advanced notation.

## Choosing a diagram

| Question | Diagram |
|---|---|
| Which external roles use which system goals? | Use case |
| What are the domain concepts and their relationships? | Class |
| What does one concrete set of instances look like? | Object |
| How do participants collaborate in one scenario over time? | Sequence |
| How are participants linked during an interaction? | Communication |
| What is the workflow and its branching/concurrency? | Activity |
| What states can one entity occupy and what changes them? | State machine |
| What software modules expose and require interfaces? | Component |
| Where do software artifacts run? | Deployment |
| How is the model organised into logical namespaces? | Package |
| What are the internal parts and ports of a classifier? | Composite structure |
| What UML language extension is defined? | Profile |
| How are multiple interactions coordinated? | Interaction overview |
| How do values/states change along a time axis? | Timing |

Do not create every diagram by default. Choose the smallest set of views that answers the user's questions.

## Use-case template

```plantuml
@startuml
left to right direction
actor "External role" as Actor
rectangle "System boundary" {
  usecase "Complete user goal" as Goal
  usecase "Mandatory shared behaviour" as Shared
  usecase "Optional extension" as Extension
}
Actor --> Goal
Goal ..> Shared : <<include>>
Extension ..> Goal : <<extend>>
note right of Extension
  Condition and extension point
end note
@enduml
```

Direction matters: the include arrow points from the including use case to the included use case. The extend arrow points from the extending use case to its base use case. Include only when required every time; extend only when optional or conditional.

## Class template

```plantuml
@startuml
class Customer {
  -customerId: UUID
  -email: String
  +changeEmail(newEmail: String): void
}
class Order {
  -orderNumber: String
  -createdAt: DateTime
  +cancel(): void
}
Customer "1" -- "0..*" Order : places
@enduml
```

Visibility: `+` public, `-` private, `#` protected, `~` package. Attribute syntax is `visibility name: Type`; operation syntax is `visibility name(parameter: Type): ReturnType`. Multiplicity is placed at each association end and must match the business rule. Composition is strong ownership, not a decorative diamond.

## Object template

```plantuml
@startuml
object "customerA:Customer" as customerA {
  customerId = "C-104"
  email = "a@example.test"
}
object "orderA:Order" as orderA {
  orderNumber = "O-501"
}
customerA -- orderA : places
@enduml
```

An object diagram is a snapshot of named instances and links, not a second class diagram.

## Sequence template

```plantuml
@startuml
actor Customer
participant "Web App" as App
participant "Order Service" as Orders
database "Order Store" as Store
Customer -> App: submitOrder()
App -> Orders: createOrder()
Orders -> Store: insert(order)
Store --> Orders: orderId
alt accepted
  Orders --> App: confirmation(orderId)
  App --> Customer: showConfirmation()
else rejected
  Orders --> App: validationErrors
  App --> Customer: showErrors()
end
@enduml
```

Time moves down. Use one scenario per diagram. Use `alt` for mutually exclusive branches, `opt` for optional behaviour, `loop` for repetition and `par` for concurrency.

## Communication template

```plantuml
@startuml
object Customer
object WebApp
object OrderService
Customer -> WebApp : 1: submitOrder()
WebApp -> OrderService : 1.1: createOrder()
OrderService --> WebApp : 1.2: confirmation
@enduml
```

Communication diagrams emphasise links and numbered messages. If exact time order is the main concern, use a sequence diagram instead.

## Activity template

```plantuml
@startuml
start
:Receive order;
:Validate order;
if (Valid?) then (yes)
  :Reserve inventory;
  fork
    :Request payment;
  fork again
    :Prepare shipment;
  end fork
  :Confirm order;
else (no)
  :Return validation errors;
endif
stop
@enduml
```

Every decision needs guards. Fork/join means concurrent work, not alternatives. Use swimlanes when responsibility needs to be clear.

## State-machine template

```plantuml
@startuml
[*] --> Draft
Draft --> Submitted : submit
Submitted --> Approved : approve [requirements met]
Submitted --> Rejected : reject
Rejected --> Draft : revise
Approved --> [*]
@enduml
```

A state persists over time; a transition is triggered by an event and may have a guard or effect. Model one entity lifecycle.

## Component template

```plantuml
@startuml
component "Web Client" as Client
component "Application API" as API
component "Order Service" as Orders
database "Order Database" as DB
Client --> API : HTTPS
API --> Orders : service call
Orders --> DB : persistence
@enduml
```

Use components for architectural responsibilities and interfaces. Do not equate every source file with a component.

## Deployment template

```plantuml
@startuml
node "User Device" as Device {
  artifact "Browser Client" as Browser
}
node "Application Host" as Host {
  artifact "Application API" as API
}
database "Managed Database" as DB
Browser --> API : HTTPS
API --> DB : secure database connection
@enduml
```

Only include infrastructure supported by known architecture facts. If a host, database, network boundary or deployment topology is unknown, label it as an assumption or omit it.

## Package template

```plantuml
@startuml
package "presentation" as Presentation
package "application" as Application
package "domain" as Domain
package "infrastructure" as Infrastructure
Presentation ..> Application
Application ..> Domain
Infrastructure ..> Domain
@enduml
```

Package dependencies should follow the architecture's intended direction. Avoid cycles and do not imply a concrete implementation that has not been chosen.

## Advanced diagrams and support limits

Composite structure, profile, interaction overview and timing diagrams are part of UML, but text-to-diagram renderer coverage and syntax can be more limited than for class, use-case, sequence, activity, state, component, deployment and package diagrams. For advanced diagrams, first check the current PlantUML reference and the actual renderer. If no reliable notation is supported, explain the limitation and offer a supported diagram or a standards-based textual specification. Never invent PlantUML syntax and claim it rendered.

## Cross-diagram consistency review

- Use the same actor, class, operation and service names across all views.
- Use case narratives explain the goals shown in the use-case diagram.
- Sequence messages correspond to plausible operations or events.
- Activity decisions correspond to narrative alternatives and business rules.
- State transitions correspond to valid lifecycle events.
- Class relationships and multiplicities agree with domain constraints.
- Component dependencies agree with package and class dependencies.
- Deployment nodes and communication paths match the known runtime architecture.
- Mark assumptions and unknowns; never turn an illustrative pattern into a requirement.
