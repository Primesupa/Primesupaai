/* Release notes are displayed newest first. To add an entry, append
   {date:"YYYY-MM-DD", title:"Short title", items:["User-facing change"]}
   to releaseNotes below. Use a date confirmed by a commit on main. */
/* Help articles are plain data. Keep copy provider-neutral and factual. */
window.PRIMESUPA_HELP_CONTENT = {
  collections: [
    {slug:"getting-started",icon:"✦",title:"Getting started",description:"The essentials for using Primesupa with confidence."},
    {slug:"chat-modes",icon:"◌",title:"Chat and conversations",description:"Manage chats, modes, voice input and message actions."},
    {slug:"images",icon:"▧",title:"Image Studio",description:"Create images, improve prompts, edit results and solve generation issues."},
    {slug:"pdfs-files",icon:"▤",title:"PDFs and files",description:"Upload documents and create polished PDFs."},
    {slug:"uml-diagrams",icon:"◇",title:"UML Studio",description:"Learn diagram types, model relationships and review complete UML views."},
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
    {slug:"chat-modes",collection:"chat-modes",title:"Choose a chat mode",summary:"Understand General assistant and American Era.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"The mode picker is in the message composer. Your choice is saved with the conversation."},
      {type:"list",items:["General assistant: the default mode for clear, helpful responses across topics.","American Era: a more casual style with American slang and relaxed phrasing."]},
      {type:"note",text:"A mode changes the response style, not the underlying safety rules or the accuracy of an answer."}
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
    ]},
    {slug:"write-image-prompts",collection:"images",title:"Write a strong image prompt",summary:"Give Image Studio the subject, composition, style and details it needs.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"A useful image request describes what should appear and how the finished image should feel. Start with the main subject, then add the setting, composition, lighting, visual style and any details that must remain visible."},
      {type:"heading",text:"A practical prompt structure"},
      {type:"list",items:["Subject: identify the person, object, scene or idea that should be central.","Setting: describe the environment, time of day and atmosphere.","Composition: say whether the view is a close-up, portrait, wide scene or overhead view; describe placement and viewpoint.","Lighting and color: mention soft daylight, dramatic shadows, warm tones or a restrained palette.","Style and finish: describe the intended visual direction, level of realism and material detail.","Constraints: state what must be included, what should be avoided and the desired aspect ratio when relevant."]},
      {type:"code",language:"text",code:"Create a cinematic editorial portrait of a lone traveler in a misty mountain village at dawn.\nComposition: medium-wide shot, subject on the right third, eye-level camera.\nLighting: soft cool morning light with warm window highlights.\nPalette: charcoal, muted blue and amber.\nFinish: realistic textures, subtle film grain, clean details."},
      {type:"note",text:"Be specific about the important details, but avoid contradictory instructions. If the first result is close, request one focused change at a time."}
    ]},
    {slug:"troubleshoot-image-generation",collection:"images",title:"Troubleshoot image generation",summary:"What to check when an image request fails or takes longer than expected.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Check whether the request clearly asks for an image and describes the intended result.","If the app reports a usage limit, wait for the applicable limit window before trying again.","If generation times out, keep the prompt and retry after checking that the connection is stable.","If the result does not match your idea, simplify the prompt and specify the most important visual details first.","If the problem continues, contact support and include the approximate time, the wording of the visible error and the browser you used."]},
      {type:"paragraph",text:"A failed request does not mean the image has been created. Wait for the generated image to appear in the conversation before treating the task as complete."},
      {type:"note",text:"Never include passwords, access tokens or private account details in an image prompt or support request."}
    ]},
    {slug:"organize-conversations",collection:"chat-modes",title:"Find and organize conversations",summary:"Use the chat list and search tools to return to previous work.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Your recent conversations appear in the sidebar. Primesupa assigns a short title based on the conversation so you can recognize its topic without opening every chat."},
      {type:"steps",items:["Open the sidebar to browse recent conversations.","Use the search and jump control to look for a conversation or an available app action.","Select a conversation to continue from its existing history.","Start a new chat when you want to keep a different task separate.","Use the conversation menu when you need to rename or delete an available chat action."]},
      {type:"note",text:"The account chat history keeps up to the 13 most recent conversations. Export important information before older conversations are pruned."}
    ]},
    {slug:"use-case-diagram-guide",collection:"uml-diagrams",title:"Use-case diagrams: actors, goals and scope",summary:"Model what external roles want to achieve with the system.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"A use-case diagram is a scope map. It shows external actors, system goals and relationships between use cases. It is not a screen map or a step-by-step workflow."},
      {type:"heading",text:"Build the diagram"},
      {type:"steps",items:["Write the system purpose and draw a clearly labelled system boundary.","Identify external roles or systems that directly interact with the system. A stakeholder is not automatically an actor.","Name each use case as a meaningful verb phrase that expresses an actor goal.","Connect actors to the goals they participate in.","Add include only for behaviour that is required every time the base use case runs.","Add extend only for optional or conditional behaviour attached to a complete base use case; state the condition or extension point."]},
      {type:"code",language:"plantuml",code:"@startuml\nleft to right direction\nactor Customer\nrectangle \"Online Store\" {\n  usecase \"Place order\" as Place\n  usecase \"Calculate total\" as Total\n  usecase \"Apply discount\" as Discount\n}\nCustomer --> Place\nPlace ..> Total : <<include>>\nDiscount ..> Place : <<extend>>\n@enduml"},
      {type:"note",text:"The include arrow points from the including use case to the included use case. The extend arrow points from the extending use case to its base use case."}
    ]},
    {slug:"class-diagram-guide",collection:"uml-diagrams",title:"Class diagrams: structure and relationships",summary:"Show classes, attributes, operations, multiplicities and domain relationships.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"A class diagram describes the static structure of a model. Start with domain concepts that have identity, lifecycle, data or responsibility; do not turn every noun into a class."},
      {type:"heading",text:"Class members and visibility"},
      {type:"list",items:["Attributes describe data, for example -email: String.","Operations describe behaviour, for example +changeEmail(value: String): void.","Visibility symbols: + public, - private, # protected and ~ package.","Use interfaces and abstract classes when the model needs to express a contract or a non-instantiable general type."]},
      {type:"heading",text:"Choose relationships carefully"},
      {type:"list",items:["Association: a structural relationship between classifiers.","Dependency: one element uses or relies on another.","Generalisation: a genuine substitutable is-a relationship.","Aggregation: a weak whole-part relationship where parts can exist independently; use sparingly.","Composition: strong ownership where the part lifecycle belongs to the whole."]},
      {type:"code",language:"plantuml",code:"@startuml\nclass Customer {\n  -customerId: String\n  -email: String\n  +changeEmail(value: String): void\n}\nclass Order {\n  -orderNumber: String\n  +cancel(): void\n}\nCustomer \"1\" -- \"0..*\" Order : places\n@enduml"},
      {type:"note",text:"Multiplicity is written at each association end. Derive both ends from explicit business rules; ask when the rule is unknown instead of guessing."}
    ]},
    {slug:"sequence-diagram-guide",collection:"uml-diagrams",title:"Sequence diagrams: interactions over time",summary:"Explain one scenario through time-ordered messages between participants.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"A sequence diagram shows how an actor and collaborating participants exchange messages during one scenario. Participants are arranged across the top and time moves downward."},
      {type:"list",items:["Choose one scenario and give it a clear name.","Identify the actor, application objects and external services involved.","Use messages with meaningful operation-like labels and plausible receivers.","Use alt for mutually exclusive branches, opt for optional behaviour, loop for repetition and par for genuine concurrency.","Keep the diagram consistent with class responsibilities and the use-case narrative."]},
      {type:"code",language:"plantuml",code:"@startuml\nactor Customer\nparticipant WebApp\nparticipant OrderService\nCustomer -> WebApp: submitOrder()\nWebApp -> OrderService: createOrder()\nalt accepted\n  OrderService --> WebApp: confirmation\nelse rejected\n  OrderService --> WebApp: validationErrors\nend\n@enduml"},
      {type:"note",text:"Do not use a sequence diagram to show every possible system behaviour at once. Create separate views for separate scenarios when that improves readability."}
    ]},
    {slug:"activity-diagram-guide",collection:"uml-diagrams",title:"Activity diagrams: workflows and decisions",summary:"Model actions, decisions, parallel work and responsibility lanes.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"An activity diagram models a workflow or process. It is useful when the order of work, decisions, alternative paths or concurrency matters."},
      {type:"list",items:["Use an initial node to begin and a final node to end the activity.","Name actions with concise verb phrases.","Label decision branches with guards such as [approved] and [rejected].","Use merge nodes to bring alternative paths together.","Use fork and join only for work that genuinely happens concurrently.","Use swimlanes to show which role or part of the system is responsible."]},
      {type:"code",language:"plantuml",code:"@startuml\nstart\n:Receive request;\n:Validate details;\nif (Valid?) then (yes)\n  :Process request;\n  :Send confirmation;\nelse (no)\n  :Show validation errors;\nendif\nstop\n@enduml"},
      {type:"note",text:"A decision is not a decorative connector. Each branch should have a clear condition and a meaningful outcome."}
    ]},
    {slug:"state-machine-diagram-guide",collection:"uml-diagrams",title:"State-machine diagrams: lifecycles and events",summary:"Describe meaningful states and the events that move an entity between them.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"A state-machine diagram describes the lifecycle of one entity or classifier. A state is a meaningful condition that persists; a transition occurs in response to an event and may have a guard or effect."},
      {type:"list",items:["Choose one entity with behaviour that depends on its current state.","Name persistent states, not one-off actions.","Label transitions with triggering events.","Add guards when a transition is valid only under a condition.","Use initial and final pseudostates to show lifecycle boundaries.","Check that each transition is allowed by the business rules."]},
      {type:"code",language:"plantuml",code:"@startuml\n[*] --> Draft\nDraft --> Submitted : submit\nSubmitted --> Approved : approve [requirements met]\nSubmitted --> Rejected : reject\nRejected --> Draft : revise\nApproved --> [*]\n@enduml"},
      {type:"note",text:"For example, Awaiting payment can be a state; Send payment reminder is an action. Do not confuse a process flow with an entity lifecycle."}
    ]},
    {slug:"architecture-diagram-guide",collection:"uml-diagrams",title:"Component, deployment and package diagrams",summary:"Choose the right architecture view for modules, runtime infrastructure or logical organization.",updated:"15 December 2026",blocks:[
      {type:"heading",text:"Component diagrams"},
      {type:"paragraph",text:"Use component diagrams to show software modules, their responsibilities, provided or required interfaces and dependencies. Do not equate every source file with a component."},
      {type:"heading",text:"Deployment diagrams"},
      {type:"paragraph",text:"Use deployment diagrams to show runtime nodes, devices or execution environments, deployed artifacts and communication paths. Include only known infrastructure; label assumptions clearly."},
      {type:"heading",text:"Package diagrams"},
      {type:"paragraph",text:"Use package diagrams to group model elements into logical namespaces and show dependencies. Avoid dependency cycles and keep the direction consistent with the intended architecture."},
      {type:"note",text:"These diagrams answer different questions. A component diagram describes software structure, a deployment diagram describes where artifacts run, and a package diagram describes logical organization."}
    ]},
    {slug:"review-uml-diagrams",collection:"uml-diagrams",title:"Review and validate a UML model",summary:"Check correctness, consistency, readability and traceability before using a diagram.",updated:"15 December 2026",blocks:[
      {type:"heading",text:"Semantic review checklist"},
      {type:"list",items:["Every actor is external to the system boundary and represents a role that interacts with the system.","Use cases express user goals rather than buttons, screens or database operations.","Include and extend relationships have the correct direction and meaning.","Class attributes, operations and relationships represent actual domain responsibilities.","Multiplicity values follow explicit business rules.","Sequence messages have plausible senders and receivers.","Activity decisions have guards and fork/join nodes represent concurrency.","State transitions are triggered by valid events and respect the entity lifecycle.","Names and responsibilities remain consistent across all diagrams.","Unknown details are marked as assumptions rather than presented as facts."]},
      {type:"paragraph",text:"A successful preview proves that the renderer accepted the diagram syntax. It does not prove that the model correctly represents the requirements. Review both the rendered diagram and the underlying rules."}
    ]},
    {slug:"use-case-narratives",collection:"uml-diagrams",title:"Write useful use-case narratives",summary:"Turn a user goal into a clear main scenario and meaningful alternative flows.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"A use-case narrative explains how an actor achieves a goal through observable interactions with the system. Use it when the diagram alone does not explain the rules, sequence or exceptions."},
      {type:"heading",text:"Recommended narrative structure"},
      {type:"list",items:["Name and goal: use a short verb phrase and describe the value the actor wants.","Primary actor and supporting actors: identify the external roles or systems involved.","Trigger: explain what starts the interaction.","Preconditions: list what must already be true before the use case begins.","Main success scenario: write numbered actor/system steps that lead to the successful result.","Alternative and exception flows: explain valid variations, failed conditions and where each flow rejoins or ends.","Postconditions: state what is true after success or a defined outcome.","Business rules and quality requirements: record constraints that affect the scenario."]},
      {type:"note",text:"Keep implementation details out of the narrative unless they are an actual requirement. A use case describes a goal and observable behaviour, not a database query or a list of screens."}
    ]},
    {slug:"advanced-uml-diagrams",collection:"uml-diagrams",title:"Object, communication and advanced UML diagrams",summary:"Understand additional UML views and when they are useful.",updated:"15 December 2026",blocks:[
      {type:"list",items:["Object diagrams show a snapshot of named instances and the links between them; they are useful for illustrating a concrete example of a class model.","Communication diagrams show collaborating objects, their links and numbered messages. Use one when object connections matter more than a vertical timeline.","Composite structure diagrams show the internal parts, ports and connectors of a classifier.","Interaction overview diagrams show high-level control flow between interaction fragments, often coordinating several sequence diagrams.","Timing diagrams show state or value changes along a time axis and can help describe real-time or protocol behaviour.","Profiles define UML extensions using stereotypes, tagged values and constraints. Use them only when a model genuinely needs a domain-specific extension."]},
      {type:"note",text:"These are valid UML diagram families, but renderer syntax and feature coverage can vary. Check the current PlantUML reference and the actual preview before promising that a specific advanced notation will display correctly."}
    ]},
    {slug:"export-uml-diagrams",collection:"uml-diagrams",title:"Preview and export UML diagrams",summary:"Review a rendered diagram and choose the right output format.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Ask Primesupa to create a diagram and provide the requirements or source model.","Review the preview for missing elements, clipped labels, confusing layout and incorrect relationships.","Use zoom controls to inspect details and fit the diagram to the preview area.","Choose PNG for a convenient image, SVG for scalable vector artwork when available, or the PlantUML source when you need to edit the diagram text.","Open the exported file and check it before adding it to a report or project."]},
      {type:"note",text:"A successful preview confirms that the diagram source was accepted. It does not prove that the UML is semantically correct. Review the model against the requirements before relying on it."}
    ]},
    {slug:"manage-memory-summary",collection:"memory-personalization",title:"Review and update your Memory summary",summary:"Find remembered context and understand what it takes to remove information.",updated:"15 December 2026",blocks:[
      {type:"steps",items:["Open the account menu and choose Settings.","Go to Personalization and open the Memory summary.","Review the information that appears in the summary.","Request an update when a detail is inaccurate or no longer useful.","To fully remove a detail, update the Memory summary and delete the original conversation and every other source that contains it, including archived chats or files."]},
      {type:"note",text:"Memory is separate from chat history. Deleting a conversation alone does not necessarily remove information that exists in another source."}
    ]},
    {slug:"understand-usage",collection:"usage-limits",title:"Understand usage information and limits",summary:"Find usage information and know what to do when a feature limit is reached.",updated:"15 December 2026",blocks:[
      {type:"paragraph",text:"Open Settings from the account menu and select Usage to review the usage information available to your account. Feature limits are enforced by the service and may apply over hourly or daily windows."},
      {type:"list",items:["Image creation: up to 5 requests per hour and 15 per day.","PDF creation: up to 10 successful PDFs per hour and 30 per day.","PDF uploads: up to 3 PDFs in one message, 10 MB per PDF and 20 pages per PDF.","Data export: up to 3 requests in a rolling 24-hour period.","Chat history: up to 13 recent conversations are retained in the account history."]},
      {type:"note",text:"Limits can change as the service evolves. If the app displays a current limit or reset message, follow the message shown in your account."}
    ]},
    {slug:"troubleshoot-pdf-uploads",collection:"pdfs-files",title:"Troubleshoot PDF uploads",summary:"Fix common problems with file size, page count, scanning and document readability.",updated:"15 December 2026",blocks:[
      {type:"list",items:["Check that each PDF is no larger than 10 MB.","Attach no more than 3 PDFs to one message.","Check that each PDF contains no more than 20 pages and that the combined PDF upload size is within the stated limit.","If a scanned document is hard to read, provide a clearer scan with sharper text and better contrast.","If the document has unusual columns, tables or page layouts, ask about one page or section at a time.","Remove passwords and confidential information that is not needed for the task."]},
      {type:"paragraph",text:"After attaching a file, check the attachment list before sending. If the upload fails again, contact support with the exact visible error and approximate time."}
    ]},
  ],
  releaseNotes: [
    {date:"2026-12-15",title:"A clearer Help Center",category:"Help Center",summary:"A more useful support library with searchable, step-by-step guides organized around the features and account tasks people use most.",items:[
      "Browse 45 practical guides across chats, images, PDFs, UML, memory, account security and privacy.",
      "Open each topic to browse every guide in that collection, search article titles, summaries and content, and find product updates in one place.",
      "The account Help menu links directly to the Help Center, release notes and contact support. Category pages now show the complete article library, with reading-time estimates and clearer navigation.",
      "Send a support request without signing in and receive a ticket ID; optional technical details can help us investigate. Guides include practical steps, checklists and UML examples where they help explain a task."
    ]},
    {date:"2026-12-15",title:"More consistent usage limits",category:"Reliability",summary:"Usage allowances are enforced consistently across supported generation and account-data workflows.",items:[
      "Usage reservations for image creation, PDF creation, PDF uploads and voice input are stored persistently.",
      "Limits are checked atomically so concurrent requests cannot bypass an account's allowance."
    ]},
    {date:"2026-12-13",title:"A more reliable and secure workspace",category:"Workspace",summary:"Improvements to request handling, diagram input checks, conversation retention and the true-black dark appearance.",items:[
      "Chat requests and server work are more tightly bounded to protect reliability under load.",
      "Unsafe diagram directives are rejected before a preview request is sent.",
      "The app keeps the 13 newest conversations and removes associated private PDF files when older chats are pruned.",
      "The true-black dark appearance and standalone legal pages received further polish."
    ]},
    {date:"2026-12-12",title:"A redesigned account menu and Settings",category:"Account experience",summary:"A cleaner account menu and a dedicated settings experience make account controls easier to find and manage.",items:[
      "The account menu is now a floating, keyboard-accessible menu with a mobile sheet.",
      "Settings has dedicated sections for account details, appearance, personalization, memory, data controls, usage and privacy.",
      "Active sessions can be reviewed and revoked, including signing out on all devices."
    ]},
    {date:"2026-12-07",title:"More control over your account and data",category:"Privacy and account",summary:"Account privacy tools make it easier to understand, export and manage information associated with your account.",items:[
      "Privacy Policy and Terms of Service are available as separate pages.",
      "You can export eligible account data as JSON and permanently delete your account.",
      "Usage information and clearer service error messages are available in the app."
    ]},
    {date:"2026-12-06",title:"Images, PDFs and message tools",category:"Creative tools",summary:"Create and work with images and documents, then refine assistant responses with the available message actions.",items:[
      "Create images in a conversation and open them in a larger viewer with retry and image actions.",
      "Upload private PDFs, ask questions about their contents and download generated documents.",
      "Create structured PDFs with document layouts, themes and multilingual text support.",
      "Copy, regenerate, branch from and give feedback on assistant replies."
    ]},
    {date:"2026-12-05",title:"Expanded UML help and chat modes",category:"UML and chat",summary:"More UML modeling guidance and conversation response styles help support both technical and everyday work.",items:[
      "UML guidance and validation cover more diagram types and clearer model relationships.",
      "Diagram previews receive stronger input checks before processing.",
      "Choose the General assistant or American Era style for a conversation."
    ]}
  ]
};
