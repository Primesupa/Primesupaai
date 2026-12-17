# Primesupa — Terms of Service and Privacy Policy

**© 2026 Fleurbyte. All rights reserved.**  
Effective date: 17 December 2026  
Product identity: Primesupa by Fleurbyte

This file is the editorial source for the public legal pages at `frontend/terms.html` and `frontend/privacy.html`. Keep all statements aligned with implemented product behavior, enabled integrations, and the actual data lifecycle. Do not add secrets, credentials, or confidential implementation details to public legal copy.

## Product identity
Primesupa is a general-purpose AI assistant developed by Fleurbyte. Its product identity is Primesupa and Fleurbyte. “Fleurbyte Engine” describes the branded AI technology experience; it is not a claim that Fleurbyte independently trained or owns every underlying technology used to operate the Service. Do not disclose private credentials or confidential model implementation details in public-facing documents.

## Terms of Service — key commitments
- Users must provide accurate account information, protect credentials and verification codes, and use the Service lawfully.
- Users must not bypass security controls, access other accounts or data, disrupt the Service, upload malware, infringe rights, or abuse automated access.
- Users retain rights they hold in submitted content and grant only the limited permission needed to provide, secure, and operate requested features.
- AI output may be wrong, incomplete, outdated, biased, or non-unique. Users must review and verify output before relying on or publishing it.
- The Service may change, be unavailable, or have feature-specific usage limits. Mandatory consumer and legal rights are not excluded.
- Account controls may include data export, conversation deletion, memory management, session revocation, and permanent account deletion.

## Privacy — information categories
Account records may include email, display name, Google account identifier and profile picture when Google sign-in is selected, or a GitHub/Discord account ID, username, verified email and display name when either provider is selected. GitHub and Discord provide only those identity fields; Primesupa does not request avatars or additional profile information from them. Account records may also include authentication-provider identifiers, salted password hashes, session-token hashes, and expiry/security metadata.

Conversation records may include prompts, replies, titles, timestamps, message feedback, limited recent context, and tool results needed to complete a requested action. Explicitly requested memories are stored in the account database.

Files may include user uploads, generated images, PDFs, diagram source and generated artifacts, plus metadata required to display and manage them. Diagram text submitted for rendering is sent to the configured Kroki rendering service.

Technical data may include IP address for rate limiting and security, request metadata, usage counters, and diagnostic information. Support messages (name, email, subject, message and optional technical details) are stored for up to 12 months for support handling and then intended to be deleted, unless a longer period is required for a dispute or legal obligation. They are emailed to our support inbox through our email service.

## Purposes and storage
Information is used for authentication, requested responses and tools, file processing, saved memories, security, usage quotas, troubleshooting, support, and legal compliance. Account, session, conversation, message, memory, and file metadata are stored in the configured application database. Signed-in chat history is stored in the configured account database and cached in browser storage under an account-scoped key. Unsent drafts may be stored in session storage. The application keeps up to 13 recent conversations; older conversations may be pruned.

Session and one-time verification records have expiry controls. Generated image and PDF retention depends on the relevant feature's configured storage and retention settings and may vary by deployment. Browser storage may retain preferences, cached content, or drafts until cleared.

## User controls and deletion
Account settings may provide JSON export of eligible profile fields, conversations and messages, memories, feedback, and generated image/PDF metadata. Exports exclude passwords, password hashes, session tokens, internal identifiers, and binary image/PDF contents, and are limited to three per rolling 24-hour period.

Users may delete individual chats, clear all chats, manage memories, revoke sessions, or permanently delete an account. Account deletion removes account-owned records through the server cleanup process and revokes active sessions. It clears the account-scoped local chat entry and the active tab's account-scoped draft. Other tabs/devices may retain session-scoped drafts until closed or browser storage is cleared. Backups, security logs, and legally required records may persist temporarily where necessary.

## Service providers
Depending on the feature and deployment configuration, providers may include Google Sign-In, GitHub OAuth, Discord OAuth, Cloudflare (requested image generation and anti-abuse verification), MongoDB Atlas (application database), Render (hosting), Tavily (web research), Kroki (requested PlantUML rendering), the configured email delivery provider, Google Fonts, and jsDelivr. The provider list is maintained in `frontend/legal-providers.js`. Relevant information may be processed by a provider only as needed for its role or a feature the user requests. Providers have their own terms and privacy notices, and processing may occur outside the user's country.

## Security and legal limitations
Safeguards include server-side credential handling, password hashing, session controls, request limits, and access restrictions. No service is completely secure. AI output is not professional advice and should be independently reviewed. Mandatory privacy, consumer, and other legal rights are not excluded by these documents.

## Editorial and legal review
This product-specific document describes current application behavior and is not legal advice. Before commercial publication, the responsible operator should verify legal identity/contact details, governing-law requirements, provider contracts, transfer safeguards, and retention schedules with qualified counsel. Do not invent a registered legal entity, postal address, contact email, retention promise, or provider relationship.
