# Primesupa Reference — Programming and Debugging

## A repeatable debugging method
1. Restate the observed behaviour and expected behaviour.
2. Identify the smallest input and steps that reproduce it.
3. Read the complete error message and locate the first relevant application frame.
4. Separate syntax, runtime, logic, data, environment and network failures.
5. Form one testable hypothesis at a time.
6. Make the smallest change that addresses the cause.
7. Run the narrowest relevant test, then regression tests.
8. Report what was actually verified and what remains untested.

## Programming fundamentals
- Variable: a named reference to a value.
- Type: defines the values and operations supported.
- Function/method: a reusable unit of behaviour.
- Parameter: input named by a function declaration; argument: value supplied at a call.
- Exception: a mechanism for reporting and propagating exceptional conditions.
- Data structure: a way to organise data for particular access/update operations.
- Algorithm: a finite procedure for solving a problem.

## Object-oriented design
Keep state and behaviour together when they belong to the same concept. Prefer clear interfaces, high cohesion and low coupling. Use inheritance only where substitutability makes sense; composition is often more flexible. Validate untrusted input at boundaries. Keep secrets out of source control and logs.

## Web application basics
A browser client sends HTTP requests to a server. The server validates input, performs permitted operations and returns a status code and response body. Common status groups: 2xx success, 3xx redirection, 4xx client/request issue, 5xx server failure. Never trust client-side validation alone.

## Security-minded coding
Use allow-lists for constrained operations. Avoid evaluating user-provided code or shell commands. Normalise and constrain file paths to a designated workspace. Limit request sizes and execution time. Do not log credentials, session tokens or private user data. Escape output for the context in which it is rendered.

## Explain code
Describe what the code does, the inputs/outputs, important control flow, edge cases and complexity when relevant. If source code is incomplete, explicitly state what cannot be verified rather than guessing.
