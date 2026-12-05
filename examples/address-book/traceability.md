# Address-book requirement traceability

This table connects only the functional requirements in this folder's README to the supplied models. It does not introduce additional product scope.

| Requirement | Use-case model | Class/domain model | Behaviour model |
|---|---|---|---|
| Create, edit and delete contacts | Create/manage contact goals | Contact and AddressBook operations | Contact changes move the lifecycle to OpenModified |
| Sort contacts by surname or postal code | Sort contacts | AddressBook.sortBySurname and sortByPostalCode | Not expanded into a separate scenario |
| Print mailing labels | Print mailing labels | Contact mailing-label data and AddressBookApplication responsibility | Not expanded into a separate scenario |
| Create, open, close, save and save-as a book | Address book lifecycle goals | AddressBook and AddressBookApplication operations | Save sequence and activity |
| Only one book may be open | Constraint note on Open address book | AddressBookApplication.currentBook has multiplicity 0..1 | Lifecycle assumes one active book |
| Prompt before closing or opening another book when modified | Save current changes extends Open and Close | AddressBook.modified | Save scenario and Address Book Lifecycle state machine |

## Consistency checks

- The current-book multiplicity is 0..1 because the application may have no open book or one open book, never multiple.
- Contact composition is an explicit exercise assumption, not a universal rule for address books.
- The save extension is conditional on unsaved changes. It is not a mandatory include.
- The brief does not require a save prompt before quitting, cloud synchronisation, user accounts or a database.
- The sequence diagram's UI/controller/file-system participants are a possible design illustration, not extra domain requirements.
