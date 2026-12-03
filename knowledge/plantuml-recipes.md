# Primesupa Knowledge Notes — PlantUML Recipes

All generated diagrams should be complete and syntactically consistent. Use fenced `plantuml` code blocks.

## Use case
```plantuml
@startuml
left to right direction
actor Student
rectangle "University Portal" {
  usecase "View timetable" as UC1
  usecase "Download certificate" as UC2
}
Student --> UC1
Student --> UC2
@enduml
```

## Class
```plantuml
@startuml
class Student {
  -studentId: String
  -name: String
  +enrol(course: Course): void
}
class Course {
  -code: String
  -title: String
}
Student "0..*" -- "0..*" Course : enrols in
@enduml
```

## Sequence
```plantuml
@startuml
actor Student
participant "Portal" as Portal
database "Student DB" as DB
Student -> Portal: signIn(credentials)
Portal -> DB: verify(credentials)
DB --> Portal: result
alt valid credentials
  Portal --> Student: showDashboard()
else invalid credentials
  Portal --> Student: showError()
end
@enduml
```

## Activity
```plantuml
@startuml
start
:Enter credentials;
if (Credentials valid?) then (yes)
  :Display dashboard;
else (no)
  :Display error;
endif
stop
@enduml
```

## State machine
```plantuml
@startuml
[*] --> Draft
Draft --> Submitted : submit
Submitted --> Approved : approve
Submitted --> Rejected : reject
Approved --> [*]
Rejected --> Draft : revise
@enduml
```

Recipe examples are illustrative. Replace entities and behaviour with the user's actual requirements; do not silently present example details as facts about their system.
