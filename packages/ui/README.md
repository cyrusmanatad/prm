# Using the parts of `@weavdash/ui`

Setup, tokens and the accent are in [packages/README.md](../README.md#using-the-design-system). Every part and state is on the component page of the prototype. The comments in `src/` describe the props.

## Which part

| For                                                                                                     | Use                                                      |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| The one main step of a view                                                                             | `Button`; every other action is secondary or ghost       |
| Going to another place                                                                                  | `TextLink`, or `<Button asChild>` if it is the main step |
| One of several known values                                                                             | `Select`                                                 |
| Actions, or an order for a list                                                                         | `DropdownMenu`                                           |
| Views of one record on one page                                                                         | `Tabs`; links in a `<nav>` if each has its own address   |
| A short edit beside the page                                                                            | `Sheet`                                                  |
| A decision                                                                                              | `Dialog`; `DialogBody` around content that may be long   |
| Destroying a record, ending access, or taking shared content offline, even if it can be published again | `ConfirmDialog`, always                                  |
| Nothing to show: empty, failed to load, paused                                                          | `PageState`                                              |
| Content that stays, but something about it changed                                                      | `Notice`: error, conflict, done, paused, read-only       |
| Content that is on its way                                                                              | `LoadingRows`, or `Skeleton` in another shape            |
| Many records to compare                                                                                 | A data table in the app, made of the parts in `./table`  |

## Forms

- Every control stands in a `Field` or `CheckboxField`, which set its id, description and error. Do not set these on the control.
- A hint says what is needed before anything goes wrong. An error says what to do: "Add an ending, such as .com", not "Invalid email".
- After a refused form, move the focus to the first field with an error. Never clear what was typed.
- If someone else changed the record first, show `Notice` with `kind="conflict"`, keep the input and offer the latest version.
- Use `readOnly` for a value that can be read and copied, and `disabled` only with a hint that says why.

## Work that takes time

- Set `pending` on the button. It keeps the focus and ignores further clicks.
- Keep one `Status` in place and change its text: "Saving…", then "Saved". It is only heard, so show the result as well.
- While a dialog is open only a `Status` inside it is heard. `ConfirmDialog` has its own.

## When a button disappears

- "Try again", "Add a lead", "Archive" and "Undo" often remove themselves. Move the focus to the title of the list or the area, which needs `tabIndex={-1}`.
- `PageState` announces a failure to load by itself. Say with `Status` when the content has arrived.
- Show the result of every action, also of one in a menu: `<Notice kind="done">`, with Undo if there is one.

## Confirmation

- Ask for what destroys a record, ends access, or takes shared content offline, even if it can be published again. That includes a save that unpublishes it. Ask too before someone leaves a page when what was typed there is then lost for good. Do not ask for other saves, for leaving a page that keeps what was typed, or for what can be undone.
- The title names the record, the description says what happens to it, and the button repeats the verb: "End access for Jonas Weber?", "End access". Never "OK" or "Are you sure?".
- `onConfirm` resolves with nothing when it is done, or with `{ message }` from the server when it was refused and can be tried again. Add `final: true` when a second try cannot help, such as after a version conflict, and let the message say what to do instead. `{ reasonError }` stands at the reason.
- Let it reject only if the result is unknown, such as after a lost connection. The dialog then offers no second try.
- If the action removes the control that opened the dialog, move the focus in `onCloseAutoFocus`, usually to the title of the list.

## Colour and text

- Accent: the main action, the current place and what is selected. Red, amber and green: a loss, a caution, a result, always with words. Stage colours: only in `Stage`.
- Rows before cards. A border separates; a shadow means that something floats.
- Say what is true: no invented figures, and no "Something went wrong" when the cause is known.
