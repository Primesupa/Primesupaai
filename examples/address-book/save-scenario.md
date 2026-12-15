# Address-book save scenario

**Trigger:** The user selects Save.

**Precondition:** An address book is open.

**Main success scenario:**
1. The application checks whether the current book has a filename.
2. If it has a filename, the application writes the current contacts to that file.
3. Otherwise, the application asks the user for a destination.
4. If the user chooses a destination, the application writes the contacts there.
5. After a successful write, the application marks the book as unmodified and confirms the save.

**Alternative flows:**
- If the user cancels destination selection, the book remains modified.
- If there is no current book, the application reports that there is nothing to save.
- If writing fails, the book remains modified and the application reports the failure.

**Postcondition:** After a successful save, the current book is unmodified and its filename is known.
