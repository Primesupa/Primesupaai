# Primesupa — Terms of Service & Privacy Notice

**© 2026 Fleurbyte. All rights reserved.**  
Effective date: 15 December 2026  
Product identity: Fleurbyte Engine

This is the source copy for the public document at `frontend/terms.html`. Keep it aligned with the actual application data flows and provider integrations.

## 1. Service and identity
Primesupa is a general-purpose AI assistant specialising in UML, software engineering, programming, learning and technical problem-solving. It also offers mathematical help, web research when available, calculations, unit conversions and PlantUML source generation.

Primesupa is powered by **Fleurbyte Engine**, the branded AI technology/application layer developed and maintained by the Fleurbyte team. This is not a claim that Fleurbyte independently trained or owns every underlying third-party foundation model. “Fleurbyte” refers to the project team and is not, by itself, a claim of registered-company status.

## 2. Accounts and acceptable use
Users must provide accurate account information, secure credentials and verification codes, and must not bypass security, access other accounts, disrupt the service, upload malware or unlawful material, infringe rights, facilitate serious harm, extract secrets or abuse automated access. Access may be restricted for abuse where permitted by law.

## 3. AI limitations
Responses can be incorrect, incomplete, outdated or biased. Review and test generated code, diagrams, calculations, citations and research before relying on them. Outputs are not professional advice and may not be unique. Check facts, licences and third-party rights before publication or commercial use. Features and model integrations may change.

## 4. Copyright
**© 2026 Fleurbyte. All rights reserved.** Primesupa/Fleurbyte Engine names, branding, original interface, artwork, software and documentation are owned by or used under licence by the Fleurbyte project team, excluding third-party materials/components. Users retain rights they hold in submitted content and grant limited permission to process it to provide and secure requested features. Generated output remains subject to applicable law and third-party rights; no promise of exclusivity or copyrightability is made.

## 5. Privacy and data
Account records may include email, display name, Google account identifier, profile picture, authentication-provider identifiers, password hashes, session-token hashes and expiry data. Email passwords are stored as salted hashes. The server processes the current prompt, limited recent conversation turns, attached files/images and relevant tool instructions/results, and sends the information needed for the requested feature to the configured AI or processing provider. Signed-in chat history is stored in the configured account database and cached in browser local storage under an account-scoped key. Unsent drafts are stored in session storage under an account-scoped key. Explicitly requested memories are stored in the account database. Requested PlantUML files are saved in the configured workspace. Diagram text you ask Primesupa to render is sent to the Kroki rendering service.

Data is used for authentication, responses, requested tools, saved memories, security, usage quotas and troubleshooting. Session and one-time verification records expire. Account settings provide a JSON export of eligible profile fields, conversations and messages, memories, feedback, and generated image/PDF metadata. Exports exclude credentials, session tokens, internal identifiers and binary image/PDF contents, and are limited to three per rolling 24-hour period. Users can delete individual chats, clear all chats, manage memories, or permanently delete the account. Account deletion removes account-owned records from the server collections and revokes active sessions; it also clears the account-scoped local chat entry and the active tab's account-scoped draft. Browser session drafts in other tabs/devices may remain until those tabs or browser storage are cleared. Support messages (name, email, subject, message and optional technical details) are stored for up to 12 months so we can respond to you, then deleted. They are emailed to our support inbox through our email service.

## 6. Third-party providers
Depending on feature and deployment configuration, providers include Google (Gemini model service, Google sign-in and Google Fonts), Cloudflare (Workers AI image generation and Turnstile anti-abuse verification), Tavily (web research), MongoDB Atlas (account/session/conversation/memory/file metadata storage), Render (hosting), the configured email delivery provider, jsDelivr (KaTeX styles and rendering scripts), and Unsplash (the default welcome-screen background image), and Kroki (PlantUML rendering; requested diagram source is sent to its service). The public provider list is maintained in frontend/legal-providers.js. Providers have their own terms and privacy notices; processing may occur outside the user's country. This disclosure is distinct from the assistant's concise product identity, Fleurbyte Engine.

## 7. Security, availability and liability
Safeguards include server-side secrets, password hashing, session controls, request limits and allow-listed tools. No service is completely secure; prompt injection remains a risk. Features may change or be discontinued. To the extent permitted by applicable law, the service is provided as available; mandatory consumer and data-protection rights are not excluded.

## 8. Applicable law and contact
Mandatory applicable laws and consumer-protection rules apply. Use the official project contact channel for support, privacy requests and security reports.

**Before commercial publication:** add and verify the responsible legal person/entity, postal address, support/privacy email, governing-law details, provider contracts and retention schedule. This is a product-specific draft, not legal advice.
