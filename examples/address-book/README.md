# Address-book UML exercise

Use this brief as the single source of truth for the example models. The target system manages a personal address book.

## Functional requirements
- Create, edit and delete contacts.
- Sort contacts by surname or postal code.
- Print mailing labels.
- Create, open, close, save and save-as an address book.
- Only one address book may be open at a time.
- Before closing the current book or opening another book, prompt to save if the current book has unsaved changes.
- Track the current filename and whether the book has unsaved modifications.

The brief does not require user accounts, cloud synchronisation, a database, or a save prompt before quitting.

## Use-case narrative: Open address book
**Primary actor:** Address Book User

**Preconditions:** The application is running. There may or may not be a current address book.

**Main success scenario:**
1. The user requests to open an address book.
2. If the current book has unsaved changes, the application asks whether to save them.
3. The user chooses to save, discard, or cancel.
4. If saving is chosen, the application completes the save before continuing.
5. The application opens the selected address book and makes it current.

**Alternative flows:** If no book is modified, open directly. If the user cancels the save prompt, the current book remains open.

**Postcondition:** At most one address book is open.

## Use-case narrative: Close address book
**Primary actor:** Address Book User

**Preconditions:** An address book is open.

**Main success scenario:**
1. The user requests to close the current book.
2. If it has unsaved changes, the application asks whether to save them.
3. The user chooses to save, discard, or cancel.
4. If saving is chosen, the application completes the save.
5. The application closes the current book.

**Postcondition:** No address book is open, unless the user cancels.

## Diagram selection
- Use case: actor goals and conditional save behaviour.
- Class/domain: AddressBook, Contact and the application's optional current-book reference.
- Sequence/activity: the save workflow.
- State machine: the lifecycle of an address book.
- Component/deployment: omitted until implementation architecture is specified.

## Modelling assumptions
The class example uses composition because contacts are owned by one address book. If contacts can be shared or survive independently, replace composition with an appropriate association.

The sequence examples use illustrative UI, controller and file-system participants to show one possible design. Those implementation participants are not additional functional requirements.
