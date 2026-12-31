/* Release notes are displayed newest first. To add an entry, append
   {date:"YYYY-MM-DD", title:"Short title", items:["User-facing change"]}
   to releaseNotes below. Use a date confirmed by a commit on main. */
/* Help articles are plain data. Keep copy provider-neutral and factual. */
window.PRIMESUPA_HELP_CONTENT = {
  collections: [
    {slug:"getting-started",icon:"✦",title:"Getting started",description:"The essentials for using Primesupa with confidence."},
    {slug:"chat-modes",icon:"◌",title:"Chat and agents",description:"Start conversations and get more from replies."},
    {slug:"images",icon:"▧",title:"Images",description:"Create, edit and use images in your chats."},
    {slug:"pdfs-files",icon:"▤",title:"PDFs and files",description:"Upload documents and create polished PDFs."},
    {slug:"uml-diagrams",icon:"◇",title:"UML diagrams",description:"Plan systems and work with diagram previews."},
    {slug:"memory-personalization",icon:"✧",title:"Memory and personalization",description:"Manage remembered details and your preferences."},
    {slug:"account-security",icon:"⌑",title:"Account and security",description:"Sign in, recover access and manage sessions."},
    {slug:"privacy-data",icon:"◈",title:"Privacy and data",description:"Understand your data and control your account."},
    {slug:"usage-limits",icon:"◷",title:"Usage and limits",description:"Know the current limits for common features."},
    {slug:"troubleshooting",icon:"⌁",title:"Troubleshooting",description:"Quick fixes for common problems."}
  ],
  articles: [
    {slug:"what-is-primesupa",collection:"getting-started",title:"What is Primesupa?",summary:"Meet your AI assistant and learn what it can help you do.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Primesupa is an AI assistant by Fleurbyte. You can use it to ask questions, learn, write, reason through problems and work with supported files."},
      {type:"heading",text:"What you can do"},
      {type:"list",items:["Have a conversation and ask follow-up questions.","Create images and make edits in Image Studio.","Upload supported documents and ask questions about them.","Create structured PDFs from a request.","Plan software systems and work with UML diagrams.","Use voice input, saved memories and account settings."]},
      {type:"note",text:"Primesupa can make mistakes. Review important answers and verify facts that matter."}
    ]},
    {slug:"start-a-chat",collection:"getting-started",title:"Start a chat",summary:"Send your first message and keep a conversation organized.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Open the Primesupa app and sign in if you want your conversations saved to your account.","Choose New chat or select an existing conversation from the sidebar.","Type your request in the message box. Add supported files when they help explain the task.","Press Enter or select Send. Use Shift + Enter to add a new line.","Continue with follow-up questions in the same conversation."]},
      {type:"paragraph",text:"Your recent conversations appear in the sidebar. Primesupa creates a short conversation label to help you find a chat later."}
    ]},
    {slug:"chat-modes",collection:"chat-modes",title:"Choose an agent",summary:"Let Primesupa pick a specialist, or choose one yourself.",updated:"31 December 2026",blocks:[
      {type:"paragraph",text:"The agent selector sits in the message composer. It starts on Auto, where Primesupa reads what you are trying to do and picks the right specialist for each request."},
      {type:"list",items:["Auto: chooses a specialist, or a team of them, again for every request.","Research, Coding, Computer, Planning, Security and Creative: stays active until you switch it or go back to Auto."]},
      {type:"paragraph",text:"A specialist still answers every question, from its own professional point of view. Open Plugins in the sidebar to turn agents, skills and tools on or off, add instructions for an agent, or install more skills."},
      {type:"note",text:"Real control of your computer happens only in Supacactus in the desktop app. An agent in chat can plan the steps, but it cannot click or type for you."}
    ]},
    {slug:"edit-regenerate-copy-replies",collection:"chat-modes",title:"Edit, regenerate and copy replies",summary:"Use the message actions to refine or reuse a response.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Use the action controls beneath a reply to copy its text, give feedback or ask Primesupa to try again when that action is available."},
      {type:"list",items:["Copy: place the reply text on your clipboard so you can reuse it elsewhere.","Regenerate: request another response to the same prompt.","Edit your prompt: change what you asked, then send the revised request.","Branch in a new chat: continue from a selected message without changing the original conversation."]},
      {type:"note",text:"The available actions can vary by message type. A generated file or image may have its own controls."}
    ]},
    {slug:"create-images",collection:"images",title:"Create images",summary:"Ask Primesupa to create an image from a description.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Describe the subject, setting, composition and style you want.","Mention important details such as colors, lighting, viewpoint and aspect ratio.","Send the request and wait for the image to appear in the conversation.","Use the image actions to open, save or continue editing when available."]},
      {type:"note",text:"Image creation is limited to 5 requests per hour and 15 per day for an account. Limits may temporarily prevent a new request."}
    ]},
    {slug:"edit-images",collection:"images",title:"Edit an image in Image Studio",summary:"Make adjustments before attaching an edited image to a chat.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Open Image Studio from the sidebar or the file attachment menu. Choose an image from your device or open an image already available in the conversation."},
      {type:"list",items:["Adjust brightness, contrast and saturation.","Rotate or flip the image and apply available filters.","Use undo and redo to review recent edits.","Save the edited image or attach it to the current conversation."]},
      {type:"note",text:"The editor works with images you choose. Keep an original copy if you may want to return to it later."}
    ]},
    {slug:"upload-pdfs",collection:"pdfs-files",title:"Upload PDFs and files",summary:"Attach documents so Primesupa can help you understand them.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Select the attachment button in the composer.","Choose one or more supported files from your device.","Review the attachment list and remove anything you did not intend to send.","Add a question or instruction, then send the message."]},
      {type:"list",items:["Each PDF can be up to 10 MB.","You can attach up to 3 PDFs to one message.","A PDF can contain up to 20 pages.","PDF attachments in one message can total up to 30 MB."]},
      {type:"note",text:"Images and supported text files have a separate 3 MB attachment limit. File support and processing can depend on the document."}
    ]},
    {slug:"ask-about-a-pdf",collection:"pdfs-files",title:"Ask questions about a PDF",summary:"Get explanations, summaries and help finding information in a document.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Attach a PDF and ask a focused question. For example, ask for a summary, an explanation of a section, a comparison of two ideas or a list of key dates."},
      {type:"list",items:["Name the page or section when you know where the information appears.","Ask Primesupa to distinguish what the document says from its own explanation.","Check important quotations, figures and page references against the original file."]},
      {type:"note",text:"A scan, unusual layout or unclear text can affect what the assistant can read. If something looks wrong, provide a clearer file or quote the relevant passage."}
    ]},
    {slug:"create-pdfs",collection:"pdfs-files",title:"Create a PDF",summary:"Turn a structured request into a downloadable document.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Ask Primesupa to create a PDF and describe its purpose and audience.","Provide the title, sections, language and content you want included.","Review the generated document and check names, figures and formatting.","Use the available PDF action to open or save the file."]},
      {type:"note",text:"PDF creation is limited to 10 successful PDFs per hour and 30 per day. A document can contain up to 30 pages."}
    ]},
    {slug:"pdf-themes-and-templates",collection:"pdfs-files",title:"PDF themes and templates",summary:"Choose a suitable structure and appearance for a generated PDF.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"When requesting a PDF, describe the kind of document you need. Available layouts include document-style and report-style structures, with supported color themes and typography options."},
      {type:"list",items:["For a report, ask for a clear title, sections and concise findings.","For a study document, request headings, definitions, examples and a summary.","For a formal document, specify the language, tone and any required organization."]},
      {type:"note",text:"The final layout depends on the content and the available PDF templates. Always review the exported pages before sharing."}
    ]},
    {slug:"uml-diagrams",collection:"uml-diagrams",title:"Create UML diagrams",summary:"Describe a system and ask for a UML diagram.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Primesupa can help plan and explain UML diagrams. Start with the system goal, its users or components, and the behavior you want to show."},
      {type:"list",items:["Use-case diagrams describe actors and their goals.","Class diagrams describe structure, attributes, operations and relationships.","Sequence diagrams show interactions over time.","Activity and state-machine diagrams describe workflows and changing states.","Component, deployment and package diagrams describe architecture and organization."]},
      {type:"paragraph",text:"Ask for a diagram preview when supported. Review names, relationships, multiplicities and direction before using it in a project."},
      {type:"note",text:"Diagrams are rendered by an external rendering service. Your diagram text is sent to it. Do not include private or confidential information."}
    ]},
    {slug:"voice-input",collection:"chat-modes",title:"Use voice input",summary:"Dictate a message instead of typing it.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Select the microphone control in the composer.","Allow microphone access when your browser asks.","Speak clearly, then finish the recording.","Review the transcript and insert it into the message, or send it when ready."]},
      {type:"note",text:"Voice input needs a working microphone and a browser that supports recording. If permission was denied, update microphone access in your browser settings."}
    ]},
    {slug:"memory",collection:"memory-personalization",title:"How memory works",summary:"Learn what may be remembered and how to review it.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Memory helps Primesupa keep useful context across conversations so you do not have to repeat stable preferences or project details. It may be formed from useful information in past chats and other sources made available to your account."},
      {type:"list",items:["Memory is separate from the messages in your chat history.","You can review and update the Memory summary in Settings under Personalization.","A saved detail may not appear in every response; memory is context, not a guarantee."]},
      {type:"note",text:"To fully remove a detail, update your Memory summary and delete the original chat and every other source that contains it, including archived chats or files."}
    ]},
    {slug:"personalization",collection:"memory-personalization",title:"Personalize Primesupa",summary:"Manage preferences and the appearance of the app.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Open the account menu and choose Settings. Use the settings navigation to find Personalization and Appearance."},
      {type:"list",items:["Review or update your Memory summary in Personalization.","Choose the app appearance in Appearance. The setting is saved in this browser.","Your selected chat mode is stored with each conversation."]},
      {type:"note",text:"Some preferences are local to the browser. Changing devices or clearing browser storage may change local appearance preferences."}
    ]},
    {slug:"sign-in-google-email",collection:"account-security",title:"Sign in with Google or email",summary:"Choose the sign-in method available on your account.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Primesupa supports email and password sign-in, and Google sign-in when it is enabled for the deployment."},
      {type:"list",items:["For email, enter the address and password associated with your account.","For a new email account, complete the email verification step if prompted.","For Google, choose Continue with Google and follow the account selection steps."]},
      {type:"note",text:"Use the same sign-in method you used when creating the account. An account created with Google may not have a separate Primesupa password."}
    ]},
    {slug:"sign-in-github-discord",collection:"account-security",title:"Sign in with GitHub or Discord",summary:"Use a verified GitHub or Discord email to sign in securely.",updated:"17 December 2026",blocks:[
      {type:"paragraph",text:"When enabled for Primesupa, choose Continue with GitHub or Continue with Discord on the sign-in or sign-up screen. You will be redirected to that provider to review the requested access and approve the sign-in."},
      {type:"list",items:["GitHub requests read access to your public profile and email addresses. Primesupa uses only an email marked both primary and verified.","Discord requests your identity and email. Primesupa uses the email only when Discord marks it verified.","Primesupa receives the provider account ID, username, verified email address and display name. It does not download avatars or other profile information.","If your provider account has no verified email, verify an email with GitHub or Discord and try again."]},
      {type:"note",text:"Use the same provider again to return to the account linked to it. If a provider option is not shown, it is not enabled for the current Primesupa deployment."}
    ]},
    {slug:"verification-codes",collection:"account-security",title:"Verification codes are not arriving",summary:"Try these steps when an email code is delayed or missing.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Check that the email address is spelled correctly.","Look in spam, junk and filtered folders.","Wait a few minutes before requesting another code.","Use the resend option if it is available, then use the newest code you receive.","If the message still does not arrive, contact support and include the approximate time of the request."]},
      {type:"note",text:"Verification codes expire and can only be used once. Never share a sign-in code with anyone."}
    ]},
    {slug:"reset-password",collection:"account-security",title:"Reset your password",summary:"Recover access to an email-based account.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Choose the password reset option on the sign-in screen.","Enter the email address for your account.","Use the recovery code sent to your email.","Choose a new password and complete the confirmation."]},
      {type:"note",text:"If your account uses Google sign-in only, it may not have a Primesupa password to reset. Sign in with Google instead."}
    ]},
    {slug:"active-sessions",collection:"account-security",title:"Manage active sessions",summary:"Review signed-in devices and sign out elsewhere.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Open the account menu and choose Settings.","Go to the Account section and find Sessions.","Review the listed sessions and their recent activity.","Revoke a session you no longer recognize or choose Sign out all sessions."]},
      {type:"note",text:"Signing out all sessions also signs out the current device. You will need to sign in again."}
    ]},
    {slug:"export-your-data",collection:"privacy-data",title:"Export your data",summary:"Download a copy of eligible account information.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Open Settings from the account menu.","Go to Data controls and choose Export data.","Confirm the export request and save the JSON file when it downloads."]},
      {type:"paragraph",text:"The export can include eligible profile information, conversations and messages, memories, feedback, and generated image and PDF metadata. It does not include passwords, session tokens or binary file contents."},
      {type:"note",text:"Exports are limited to 3 requests per rolling 24-hour period."}
    ]},
    {slug:"delete-a-chat",collection:"privacy-data",title:"Delete a chat",summary:"Remove one conversation and its associated stored content.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Find the conversation in the sidebar.","Open its conversation menu.","Choose Delete and confirm the action."]},
      {type:"paragraph",text:"Deleting a chat removes its stored messages and associated generated images and PDFs. Saved memories are managed separately."}
    ]},
    {slug:"delete-account",collection:"privacy-data",title:"Delete your account",summary:"Understand what happens when you permanently delete your account.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Open Settings from the account menu.","Go to Data controls and choose Delete account.","Read the confirmation details and type DELETE when asked.","Confirm only if you are sure you want to continue."]},
      {type:"paragraph",text:"Account deletion removes the account and its account-owned records, including sessions, conversations, messages, memories, uploaded and generated files, and related account records. The action is permanent."},
      {type:"note",text:"Export any information you want to keep before deleting your account."}
    ]},
    {slug:"chat-history-retention",collection:"privacy-data",title:"How long is chat history kept?",summary:"Understand the recent conversation retention limit.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"The app keeps up to your 13 most recent conversations in the account chat history. Older conversations may be pruned as new chats are created."},
      {type:"paragraph",text:"You can delete an individual conversation or clear all conversations from the sidebar. Saved memories are managed separately from chat history."}
    ]},
    {slug:"privacy-basics",collection:"privacy-data",title:"Privacy basics",summary:"A short overview of data handling and your choices.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Primesupa processes account details, conversations, files and feature data to provide the service, protect accounts, maintain usage limits and troubleshoot problems. Content may be sent to the relevant processing service when needed to fulfil a request."},
      {type:"list",items:["You can export eligible account data.","You can delete individual chats and saved memories.","You can manage active sessions and permanently delete your account.","Browser storage may keep local preferences and drafts."]},
      {type:"links",items:[{label:"Read the Privacy Policy",href:"/privacy"},{label:"Read the Terms of Service",href:"/terms"}]}
    ]},
    {slug:"why-an-answer-can-be-wrong",collection:"troubleshooting",title:"Why can an answer be wrong?",summary:"Understand AI limitations and how to check important information.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"AI-generated answers can be incomplete, outdated, misleading or confidently incorrect. The assistant may misunderstand a question, miss context in a file or make an error in a calculation."},
      {type:"list",items:["Ask for assumptions and steps to be explained.","Provide relevant context and correct mistakes directly.","Check important facts against reliable primary sources.","For code, run tests and review the result before relying on it."]},
      {type:"note",text:"Do not use an AI response as the only basis for a medical, legal, financial or safety-critical decision."}
    ]},
    {slug:"file-safety",collection:"pdfs-files",title:"File and image safety",summary:"Protect private information when uploading or creating content.",updated:"15 December 2026",blocks:[
      {type:"list",items:["Only upload files you have the right to share and process.","Remove passwords, access tokens and other secrets before uploading.","Avoid including private or confidential content in a diagram preview request.","Review generated files before sharing them with other people.","Do not use the service to create harmful, deceptive or unlawful material."]},
      {type:"note",text:"Uploaded content is processed to fulfil your request. Read the Privacy Policy for more information about service providers and data handling."}
    ]},
    {slug:"using-primesupa-on-phone",collection:"getting-started",title:"Use Primesupa on a phone",summary:"Tips for the mobile layout and touch controls.",updated:"15 December 2026",blocks:[
      {type:"list",items:["Open the sidebar using the navigation button to find recent chats and tools.","Use the composer attachment control to add supported files.","Tap the microphone to dictate a message.","Open the account menu for Settings, memory, usage and help.","Scroll within long settings and document pages; use Back to return from a submenu."]},
      {type:"paragraph",text:"The interface adapts to narrow screens. If a control is difficult to reach, rotate your phone or close the sidebar to give the conversation more room."}
    ]},
    {slug:"keyboard-shortcuts",collection:"getting-started",title:"Keyboard shortcuts",summary:"Work faster with the available keyboard controls.",updated:"15 December 2026",blocks:[
      {type:"list",items:["Ctrl or ⌘ + K: open search and jump actions.","Ctrl or ⌘ + Shift + ,: open Settings.","Enter: send the message when the composer is ready.","Shift + Enter: insert a new line.","Ctrl + Shift + Space: start or stop voice input.","Esc: close the current menu or dialog."]},
      {type:"note",text:"Some shortcuts depend on your operating system and browser. A shortcut may not run while a different dialog or input is active."}
    ]},
    {slug:"usage-limits-overview",collection:"usage-limits",title:"Usage limits overview",summary:"See the current limits for images, PDFs and data exports.",updated:"15 December 2026",blocks:[
      {type:"list",items:["Image creation: 5 per hour and 15 per day.","PDF creation: 10 per hour and 30 per day.","PDF uploads: up to 3 PDFs per message, 10 MB per PDF and 20 pages per PDF.","Data export: 3 requests per rolling 24-hour period.","Recent chat history: up to 13 conversations are kept."]},
      {type:"paragraph",text:"Usage counters are enforced by the service. When you reach a limit, wait for the relevant time window to pass before trying again."}
    ]},
    {slug:"troubleshoot-common-issues",collection:"troubleshooting",title:"Troubleshoot common issues",summary:"A few checks for loading, uploads, voice and sign-in problems.",updated:"15 December 2026",blocks:[
      {type:"list",items:["If a page does not load, refresh it and check your connection.","If a file is rejected, check its type, size and page count.","If voice input fails, check microphone permission and try again.","If sign-in fails, confirm the account email and use the correct sign-in method.","If an action says a usage limit was reached, wait before retrying."]},
      {type:"paragraph",text:"If the problem continues, contact support with a short description, the page or feature involved and the approximate time it happened."}
    ]}
  ],
  releaseNotes: [
    {date:"2026-12-20",title:"Share your screen with Primesupa (desktop app)",items:[
      "Choose Share my screen from the + menu, or ask what is on your screen, then pick a screen or window.",
      "You see a preview first, and nothing is sent until you press Send to Primesupa.",
      "The image is not saved on your computer."
    ]},
    {date:"2026-12-20",title:"Choose your sign-in method in the desktop app",items:[
      "The desktop app now shows Google, GitHub and Discord buttons, like other desktop launchers.",
      "GitHub and Discord go straight to the provider in your default browser, then return you to the app.",
      "The update window has a new glass design with a clear list of what changed."
    ]},
    {date:"2026-12-19",title:"Sign in to the desktop app with your browser",items:[
      "In the Primesupa desktop app, sign-in now opens your default browser, so your saved accounts and passkeys work.",
      "After you confirm in the browser, the app signs in automatically.",
      "The app and browser icons are now the plain Primesupa logo on a transparent background."
    ]},
    {date:"2026-12-19",title:"Chromatic sign-in buttons",items:[
      "Sign-in and sign-up buttons now use a clear glass surface with a softly moving spectrum border.",
      "The effect is reduced automatically when reduced motion is enabled."
    ]},
    {date:"2026-12-19",title:"New liquid-glass logo",items:[
      "The Primesupa mark now has a refined liquid-glass finish with matching dark and light versions.",
      "Compact versions keep the logo crisp in the sidebar, chat and browser tab."
    ]},
    {date:"2026-12-18",title:"Living Orb image creation",items:[
      "Image requests can now form a softly glowing point-cloud silhouette of the subject before it dissolves into the finished image.",
      "The image is revealed in the same reserved space, with the usual image actions appearing after the transition.",
      "When reduced motion is enabled or WebGL2 is unavailable, image creation keeps the familiar progress card. Shape previews are optional and do not affect image generation."
    ]},
    {date:"2026-12-17",title:"Clearer sign-in fields",items:["Field labels stay visible and move smoothly as you focus or complete each field."]},
    {date:"2026-12-17",title:"A calmer sign-in experience",items:["The sign-in and sign-up screens now share a refined, responsive layout with clearer fields and provider actions."]},
    {date:"2026-12-17",title:"Clearer provider sign-in",items:[
      "The login and sign-up screens now explain that email and password sign-in can be used alongside available identity providers."
    ]},
    {date:"2026-12-17",title:"GitHub and Discord sign-in",items:[
      "Sign in or create an account with GitHub or Discord when the provider is enabled by the deployment owner.",
      "Provider buttons appear only when both server-side OAuth credentials are configured.",
      "Only verified email addresses are accepted, with secure account linking and existing session protection."
    ]},
    {date:"2026-12-17",title:"Settings glass surfaces",items:[
      "Fixed the Settings dialog to use the shared translucent glass surface in dark and light themes.",
      "Made nested settings cards, navigation states and fields translucent while keeping text and controls readable.",
      "Lightened and blurred the Settings backdrop so the workspace remains visible behind the dialog."
    ]},
    {date:"2026-12-17",title:"Sidebar footer blends into the sidebar",items:[
      "The account profile and Collapse sidebar area now inherit the sidebar surface in both themes, with a single subtle top border."
    ]},
    {date:"2026-12-17",title:"Composer and message polish",items:[
      "The composer dock is transparent so the universe background remains visible around the message box.",
      "Assistant identity and timestamps now sit together on the left of each message header.",
      "The sidebar footer follows the sidebar surface, and mobile scroll-rail and arrival effects stay clear of the topbar and composer."
    ]},
    {date:"2026-12-17",title:"Glass popups across Primesupa",items:[
      "Settings, account menus, Help, pickers, search, confirmations and message popouts now share a consistent translucent glass surface in dark and light themes.",
      "Dialog backdrops use a lighter dim with blur so the workspace remains visible, while input surfaces stay more opaque for readability.",
      "Glass effects adapt to smaller screens, reduced transparency preferences and browsers without backdrop-filter support."
    ]},
    {date:"2026-12-17",title:"Primesupa 1.0.2",items:[
      "The runtime version label now reads the validated public version directly in Settings and the Help Center."
    ]},
    {date:"2026-12-17",title:"Primesupa 1.0.1",items:[
      "The app now reports its runtime version consistently in assistant identity answers, Settings and the Help Center.",
      "A version bump is required for every frontend or backend change, with release notes kept alongside each release."
    ]},
    {date:"2026-12-15",title:"A clearer Help Center",items:[
      "Browse 29 practical guides across chats, images, PDFs, UML, memory, account security and privacy.",
      "Search article titles, summaries and content, and find product updates in one place.",
      "The account Help menu links directly to the Help Center, release notes and contact support.",
      "Send a support request without signing in and receive a ticket ID; optional technical details can help us investigate."
    ]},
    {date:"2026-12-15",title:"More consistent usage limits",items:[
      "Usage reservations for image creation, PDF creation, PDF uploads and voice input are stored persistently.",
      "Limits are checked atomically so concurrent requests cannot bypass an account's allowance."
    ]},
    {date:"2026-12-13",title:"A more reliable and secure workspace",items:[
      "Chat requests and server work are more tightly bounded to protect reliability under load.",
      "Unsafe diagram directives are rejected before a preview request is sent.",
      "The app keeps the 13 newest conversations and removes associated private PDF files when older chats are pruned.",
      "The true-black dark appearance and standalone legal pages received further polish."
    ]},
    {date:"2026-12-12",title:"A redesigned account menu and Settings",items:[
      "The account menu is now a floating, keyboard-accessible menu with a mobile sheet.",
      "Settings has dedicated sections for account details, appearance, personalization, memory, data controls, usage and privacy.",
      "Active sessions can be reviewed and revoked, including signing out on all devices."
    ]},
    {date:"2026-12-07",title:"More control over your account and data",items:[
      "Privacy Policy and Terms of Service are available as separate pages.",
      "You can export eligible account data as JSON and permanently delete your account.",
      "Usage information and clearer service error messages are available in the app."
    ]},
    {date:"2026-12-06",title:"Images, PDFs and message tools",items:[
      "Create images in a conversation and open them in a larger viewer with retry and image actions.",
      "Upload private PDFs, ask questions about their contents and download generated documents.",
      "Create structured PDFs with document layouts, themes and multilingual text support.",
      "Copy, regenerate, branch from and give feedback on assistant replies."
    ]},
    {date:"2026-12-05",title:"Expanded UML help and chat modes",items:[
      "UML guidance and validation cover more diagram types and clearer model relationships.",
      "Diagram previews receive stronger input checks before processing.",
      "Choose an agent from the composer, or leave it on Auto."
    ]}
  ]
};
