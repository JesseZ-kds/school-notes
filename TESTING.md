# Testing by hand

Each version adds a section: steps to try in Obsidian, and what you should see.
Open `test-vault/` as a vault in Obsidian (or run `npm run dev` with `OBSIDIAN_VAULT` set to your vault),
and turn on "School notes" under Settings → Community plugins.

## 0.1.0 Project setup and A4 pages

1. Open `0.1 Pages/Three pages` in reading view.
   You should see three white A4 sheets on a grey desk (dark sheets on a darker desk in a dark theme),
   with a gap between the sheets. The text ends about halfway down the third sheet.
2. Scroll from the first to the last sheet.
   No line of text sits in the empty band at the bottom of a sheet or in the gap between sheets.
   The last line of the note ("The last line of the note lands on the third sheet.") is on sheet 3.
3. Open `0.1 Pages/One page`.
   Exactly one sheet, no empty second sheet below it.
4. Open `0.1 Pages/Plain note`.
   It looks exactly like any other note in your theme: no sheet, no desk.
5. In `Three pages`, switch to editing view, delete `lined-paper` from `cssclasses`, switch back to reading view.
   The note looks like a normal note again. Undo the change: the sheets come back without reopening the note.
6. Make the window narrower and wider, or change the zoom (Ctrl + / Ctrl -).
   The sheets stay A4; after a moment the text is on whole sheets again.
7. Run "Paper: layout report" from the command palette on `Three pages`, paste the result somewhere.
   It says how the note was paged (columns or pushed blocks), "3 sheet(s)", and lists every block with its sheet.
8. Run "Paper: copy debug info" and paste it.
   It shows the plugin and Obsidian versions, your theme, the note's classes and the settings.
9. Turn the plugin off under Settings → Community plugins.
   Every note looks as it did before the plugin was installed; nothing in the note's text changed.
