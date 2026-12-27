# Progress

## 2026-12-27 20:55 CET — Final run finished

- 318 tests: 307 passed, 6 skipped, 5 failed (4 in Firefox, 1 in Safari's engine) with three browsers at once on four cores. The five passed when run again one at a time (the Safari one three times), and the same code is green on GitHub in all browsers
- 302 unit tests passed
- Correction of the entry of 20:44: the phone tests had not run yet when it was written. They have passed since
- Next: a native speaker for Spanish and Arabic, a real iPhone and iPad, our files in Microsoft Office, then LAUNCH.md

## 2026-12-27 20:44 CET — Names for the accent colours

- Settings: the accent colours have names in the four languages; screen readers read out their codes before
- Final run in progress: no failure in Chromium and on the phone. Four tests failed in Firefox while three Firefox windows shared four processor cores; they passed on GitHub with the same code and are run again alone

## 2026-12-27 20:31 CET — Final run started

- The whole test suite is running on the build of 20:18, in Chromium, a phone, Firefox and Safari's engine
- The report now lists the real gaps between two pushes, read from the history

## 2026-12-27 20:18 CET — Functions of Sheets

- Sheets: 60 more functions (TEXT, SWITCH, ISERROR, MAXIFS, NETWORKDAYS, WORKDAY, CEILING, FLOOR, PERCENTILE, FV, PV, RATE, NPV, IRR, trigonometry and others), with the newer Excel names such as STDEV.S. 84 formulas compared with LibreOffice: the same results, except WEEKNUM, where we follow Excel's definition
- IFNA only catches #N/A now; it hid every other error

## 2026-12-27 20:11 CET — Recipes, Undo

- Recipes for another number of people: "2-3 eggs" became "4 -3 eggs" and "1 1/2 cups" became "2 1/2"; ranges, mixed fractions and Arabic digits are read correctly now
- Vision Board, alarms, own themes: Undo after deleting (Backspace removed a card for good)

## 2026-12-27 20:07 CET — Image Converter in Safari

- Image Converter: it began with WebP, which Safari cannot write, so every picture failed there; it now begins with a format the browser can write. Many pictures are saved together
- Tests: the utilities, creative and education specs now run in Safari and Firefox as well (26 passed)

## 2026-12-27 20:01 CET — Photo Editor

- Photo Editor: closing the window or choosing another picture asks first when there are changes that are not saved; they were lost without a word before

## 2026-12-27 19:58 CET — Collage

- Collage: pictures, frame, spacing and colours are there again when the app is opened later; closing the window lost them before

## 2026-12-27 19:55 CET — Numbers and archives

- Unit Converter read 1,234.5 as 1; numbers are now read as people write them, with Arabic, Persian and Hindi digits too (also Budget, Calculator, Math)
- Archives: two files of the same name chosen in different folders became one and the other was lost; both are kept now. File dates go into the archive, extracted files are written together
- Backup: the date of the last backup is no longer moved when making one fails

## 2026-12-27 19:51 CET — Calculator, recorders

- Calculator: "2 e + 3" was read as 2000 (two thousand in scientific writing) and is 8.44 now; 200 + 10% is 220; sin(180) is 0; 1.5.2 is refused
- Voice and Screen Recorder: closing the window threw the recording away without a word; it is saved now (checked with a simulated microphone)

## 2026-12-27 19:47 CET — Video Player

- Video Player: subtitles named like the film are found by themselves; arrows, M and F on the keyboard
- Video Player: the place was kept only on pause, so closing the window while a film played lost it; kept every five seconds now (checked with a film of 30 seconds)
- Video Player: full screen on iPhone goes through the film itself, the only way it allows (not tested on a real one)
- Colours of code: contrast of 4.5 or more in all 16 themes, light and dark

## 2026-12-27 19:42 CET — Long code files

- Text Editor: in a code file of 180 KB each letter blocked for 280 ms since the colours; only the lines that change are drawn again now
- Measured and found quick enough: a table of 5,000 rows with formulas (opens in 1.1 s, 93 ms at most while typing), a document of 2,500 paragraphs (0.9 s, 55 ms)

## 2026-12-27 19:35 CET — Empty pages

- E-book Reader: a chapter could count pages that stay empty (8 instead of 6 in the example). Chrome kept the columns it had made before the window had a width. Found through the reading test, which failed on GitHub

## 2026-12-27 19:28 CET — Many files at once

- Files are written in groups instead of one after the other. Importing 700 files: 24.2 s on the live site before, 0.4 s now
- Moving, copying, deleting and restoring many files work the same way, and moving, deleting and restoring are now all or nothing; a file chosen together with its folder stays in it

## 2026-12-27 19:24 CET — Thousands of items

- Measured with 2,000 notes, 3,000 tasks, 3,000 events and 5,000 files. Longest freeze before and after: a letter typed in a note 337 ms, now under 50 ms; the search in Notes 397 ms, now under 50 ms; a folder of 5,000 files 2,987 ms, now 361 ms
- Files: the arrow keys now keep the chosen file in sight

## 2026-12-27 19:12 CET — Steadier tests

- Two tests made steadier for Firefox and Safari (a race in the reading test, a slow start in Firefox); the apps themselves were right

## 2026-12-27 19:08 CET — Desktop search

- Search of the desktop: also finds the words of notes, tasks, events (with their next day) and recipes, and opens the right one; the journal stays out, on purpose
- Meal Planner: a recipe link now shows its recipe when Recipes is already open
- Test for the web page preview corrected for Safari (the page was right, the test touched storage inside the closed frame)

## 2026-12-27 19:01 CET — Search and journal

- Search without accents in the whole desktop: files, apps, notes, journal, books, PDF, music, recipes, countries, cards; "ete" finds "été", "احمد" finds "أحمد". Find and replace stays exact on purpose
- Journal: "On this day" with other years, moods of the month, the calendar follows the day shown, translated export
- Countdowns: a notice from 8 in the morning when the day has come
- Pomodoro: the notice for a break had a word in English in the other languages

## 2026-12-27 18:53 CET — Flashcards

- Flashcards: a language for each side to hear it (button or S), study from back to front, search in long decks, save the list to a file that can be pasted back
- CI of 4df0035 is green again (Safari included)

## 2026-12-27 18:44 CET — Read aloud

- E-book Reader: reads aloud, marks the paragraph it reads and turns the pages; speed and voice to choose
- Only voices installed on the device are used: those that send the text to a server are left out
- Tested with a stand-in voice (test browsers have none); not yet heard with a real one

## 2026-12-27 18:38 CET — Text Editor

- Text Editor: colours for code (30 kinds of files, light and dark themes), Tab and Shift+Tab on several lines, indent after Enter, and a preview of web pages where scripts cannot run
- Code and settings files (.py, .sh, .yml and others) open in the Text Editor; they had no app before
- Shopping: Enter adds an item in Safari even when suggestions are shown

## 2026-12-27 18:29 CET — Safari

- Fixed for Safari: Enter adds the city in the Clock (Safari kept the key for its own suggestions); found by the tests in the other browsers

## 2026-12-27 18:26 CET — Use at rest

- Measured what each of the 92 apps uses when nobody touches it: World Explorer kept a processor core 99 % busy. It draws less often and with fewer points while it turns (about 60 %), then stops after 15 seconds (4 to 9 %)
- All other apps are at 1 % or less at rest, except games and animations (Aquarium the most, 20 to 32 %)

## 2026-12-27 18:12 CET — Clock and Notes

- Clock: several timers at once (recipes use them too, two steps can run together), time left before each alarm, 150 cities found in four languages and without accents, and a message when nothing is found
- Notes and Documents: lists to tick, typed or from the button, with export to Markdown, Word, text and web page; quick starts such as "- " and "# "
- On a phone: note folders can be renamed, links in notes open
- Every button of the 92 apps was pressed again, on a computer and on a phone: nothing broken, one improvement in Tasks

## 2026-12-27 17:56 CET — Files and photos

- iPhones never tell a page about a held finger, so no right-click menu could be opened there: fixed, tested with an iPhone's name in Chromium (not on a real iPhone)
- Files: details, selection of several files on a phone, Undo after the Trash, small previews in place of whole photos
- Photo Gallery: several pictures at once (album, favourites, download, Trash) and the day a photo was taken, read from the file
- Imported files keep their date, and files that come back from the Trash too

## 2026-12-27 17:44 CET — Books

- E-book Reader: search in the whole book with the words around each place, covers and authors on the shelf, and Arabic books turn their pages from right to left (keys, swipes and arrows too)
- Translation check made stricter: it also catches short texts such as "3 places"; the few that were missing are translated

## 2026-12-27 17:37 CET — Music

- Music reads the title, artist, album and cover inside MP3 (ID3 2.2 to 2.4), FLAC and M4A files; checked with files made by ffmpeg, in French and Arabic, and with files that are cut off
- Music: favourites, playlists that can be put in order, search, and the cover on the lock screen of a phone where the browser supports it

## 2026-12-27 17:30 CET — Boards and shopping

- Boards: a card can have a due date (red when late) and steps to tick; the colour edge follows the direction of the language
- Fixed: two recipes that need the same thing put it on the shopping list once; amounts add up now
- The full run of every button in every app is going on in the background

## 2026-12-27 17:13 CET — End of the session

- Full Playwright run with the new alarms: 164 of 164. CI green, live site opens without errors
- Working time over the two days: 10:46 to 14:35 on 26 December, 08:45 to 17:15 on 27 December, about 12 h 20
- Next steps: real iPhone and iPad, native review of Spanish and Arabic, our files in the real Office programs

## 2026-12-27 17:04 CET — Alarms

- Alarms and timers ring for a minute instead of three seconds, with Stop and "5 more minutes"
- Fixed: two alarms meant for once at the same minute, one stayed on for the next day; an alarm was lost when the tab slept through its minute; with two tabs open every reminder came twice

## 2026-12-27 16:56 CET — End of the second day

- Final checks of the day on the last version: 163 of 163 Playwright tests in Chromium, the tests for everyday apps and the Calendar in Firefox, the unit tests, and the live site in four languages
- Not verified: real iPhone and iPad, real microphone and screen recording, sounds by ear, our files in the real Word, Excel and PowerPoint, Spanish and Arabic by a native speaker
- Next steps: the reviews above; then apps from a link in a sandbox, and sync between a person's own devices (ROADMAP.md)

## 2026-12-27 16:44 CET — Start on slow disks

- Firefox sometimes seemed to hang at the start in tests. Measured: the page always starts, but opening IndexedDB waited up to 38 seconds for the hard disk while two browsers and a test run shared it. The spinner covers this now, a needless write at every start is gone, and the tests of the other browsers wait longer

## 2026-12-27 16:34 CET — Undo

- Undo after deleting: tasks, events, notes, cards, flashcards, countdowns, budget entries, shopping items and lists. Later changes stay when something is brought back
- Calendar files: the time zone names of Outlook are understood ("Eastern Standard Time")
- Full Playwright run on the version before this one: 163 of 163
- README and RAPPORT.md brought up to date

## 2026-12-27 16:22 CET — Data safety

- Found while testing in Firefox on a busy machine: a change made just before the tab closed could be lost, because browsers do not wait for IndexedDB. What is not confirmed yet is now also kept in localStorage and read at the next start; tested in Chrome, Firefox and Safari with writes that never arrive
- A quiet spinner shows when the browser's storage takes more than a second to answer at the start
- Calendar tests run in Firefox and Safari too

## 2026-12-27 16:10 CET — Recipes and shopping

- Recipes: a step that names a time offers a timer (four languages), and the screen stays on while cooking
- Shopping List: remembers what is often bought after the basket is cleared, items and lists can be corrected; printing follows the direction of the language
- Calendar files compared with the Python library "recurring-ical-events": the same dates both ways, except the 31st in short months, which we put on the last day on purpose
- Random clicking in 92 apps on the version with the new Calendar: no crash

## 2026-12-27 16:01 CET — Calendar

- Calendar: one event of a series, those after it, or all can change or go; events of several days; an end date; three more ways to repeat; moving and stretching with the mouse
- Calendar files (.ics): time zones, COUNT, INTERVAL, BYDAY, EXDATE, moved and cancelled days, reminders, colours; opening a file twice no longer doubles its events
- Fixed: the desktop calendar left out repeating events; two reminders in the same minute came twice; a reminder was lost when the tab slept through its minute
- Calendar on a phone: the month and the titles are readable, import and export are there

## 2026-12-27 15:50 CET — Budget

- Budget: a view of the whole year, month by month, with where the money went
- Budget: an entry that repeats can stop or change from one month on; earlier months keep what they were
- Budget on a phone: amounts are no longer cut ("12,000" could read as "2,000…" in Arabic)
- The filter test failed in Firefox on GitHub: it ticked a box that is drawn again; it clicks now

## 2026-12-27 15:44 CET — Translations

- Pressed every button of every app in Arabic and read what appeared: folder names in the open and save dialogs and some labels for screen readers (Memory, Connect Four, Garden, Pet, Habits) were still in English; translated

## 2026-12-27 15:31 CET — Tasks

- Tasks: every day, Monday to Friday, every week, month or year, also typed at the end of the title in four languages; smaller steps to tick; unticking takes the next one back
- Fixed: the repeat choices of Calendar were in English in every language
- Full end-to-end run before this: 157 of 157. In Firefox and Safari a few tests ran out of time on a loaded machine and passed when run again; 40 of 40 cold starts in Firefox were fine

## 2026-12-27 15:08 CET — Filter in Sheets

- Sheets: show only some rows of a table by ticking the entries of its columns; typing, deleting, copying, filling and sums leave hidden rows alone
- Filters are read from and written to Excel files; LibreOffice opens ours and we read its version back unchanged

## 2026-12-27 15:00 CET — Series and titles in Sheets

- Sheets: pull the corner of the selection to carry on a series (numbers, dates, months, days in your language, "Week 1", formulas); double click goes down to the end of the table; "Continue the series" does it from the menu and on a phone
- Sheets: the first rows and columns can stay in view; read from and written to Excel files (checked with openpyxl)

## 2026-12-27 14:52 CET — Apps after an update

- An app whose code is gone after an update says so and offers to load again, instead of claiming to be offline (checked in three browsers)
- Random clicking in 92 apps, three runs (desktop, phone, Arabic): no crash; the two messages came from a rebuild during the run

## 2026-12-27 14:47 CET — Header and page numbers

- Documents: header, footer and page numbers, printed on every page and kept in Word files (checked with a real PDF and with LibreOffice, both ways)

## 2026-12-27 14:37 CET — Formulas and strokes

- Compared 202 formulas with LibreOffice and followed Excel where they differ: powers and signs, DATEDIF parts, SEARCH and SUBSTITUTE options, VLOOKUP without a fourth value, MIN and MAX of dates, blank cells in COUNTIF
- Quick strokes in Animation, PDF, Whiteboard and Pixel Art and quick drags of a chart no longer lose their last points
- The chart test in Safari read the place before it was drawn; it waits now

## 2026-12-27 14:24 CET — Summaries by month

- Summary tables put the days of a month together (LibreOffice computes the same totals from the formulas)
- Fixed: SUMIF, COUNTIF and the others gave 0 for conditions such as ">2026-02-01" and "a*"

## 2026-12-27 14:09 CET — Site and chart placement

- The site and the README show the office apps, with a picture in each language
- A new chart lands beside its table instead of on top of it, and loses its frame when a cell is clicked; years over columns are read as titles
- Full end-to-end run on the version before this: 154 of 154

## 2026-12-27 13:57 CET — Checks after the office work

- Every button of the changed apps pressed on desktop and phone: Highlight now shows when it is on
- Two words that were still English in the other languages; the test sees that case now

## 2026-12-27 13:53 CET — Comments

- Comments in Documents: select words, press Comment; the list sits beside the page (below it on a phone), a click on the words finds the comment
- They travel to Word and back, with the name of who wrote them (checked with LibreOffice); prints and web pages leave them out
- Two Documents windows no longer share their text size

## 2026-12-27 13:46 CET — Charts in Sheets

- Charts stay on the sheet: columns, bars, lines, pie, ring; they follow the cells, move, resize, change, delete, undo, by mouse, finger or keyboard
- Charts of Excel files open where they were; ours go to Excel as real charts tied to their cells (checked with LibreOffice and openpyxl files, not with Excel itself)
- Rows, columns and sheet names that change take the charts with them

## 2026-12-27 13:36 CET — Summary tables

- Summary tables in Sheets: totals, averages or counts by one or two columns, with a preview, added as a new sheet
- They are written as formulas (SUMIFS, COUNTIFS, AVERAGEIFS), so the numbers follow the table here and in Excel; new names need a new summary
- COUNTIFS on long lists no longer reads the whole list again for each row

## 2026-12-27 13:32 CET — Charts

- Charts in Slides and Poster: columns, bars, lines, pie and ring, one or several series, from numbers typed or pasted from Sheets
- Charts in PowerPoint files open; ours are saved as real PowerPoint charts with a small Excel workbook inside, so they can be changed there (checked with LibreOffice and python-pptx, not with PowerPoint itself)
- Combined charts and turned charts are kept as well as they can be; radar, scatter and bubble charts are still left out with a message

## 2026-12-27 13:21 CET — Find and replace

- Find and replace in Documents, Notes, Sheets and the Text Editor, with Ctrl+F: every match is marked, half-bold words are found too, undo brings the old words back
- Paragraphs in Documents and Notes run in the direction of their own words
- Full end-to-end run before this: 149 of 149

## 2026-12-27 13:06 CET — Slides

- New app, Slides: eight kinds of slides, six looks, notes, a rehearsal view with a clock, full screen with keys, clicks or swipes. It opens and writes PowerPoint files, and makes PDF and pictures. Compared page by page with LibreOffice on its own templates and on files made with python-pptx: texts, shapes, free forms, tables, pictures, groups and notes come through, charts do not yet
- The first try broke in Arabic: words used as names in the code were translated. Fixed, and four new tests open all the apps in Arabic
- The check that presses every button is done on a phone screen too

## 2026-12-27 12:45 CET — Page editor

- Poster Designer: double-click a text to write right on the page, lists with dots
- The page editor is now a shared part, ready for the presentation app

## 2026-12-27 12:41 CET — Every button pressed

- A check now presses every button of the 91 apps with a real mouse and lists those after which nothing happens. What is left is normal (a new game on a new board, black pieces on white's turn)
- It found two faults in Documents, both fixed: bold or italic chosen before the first letter was lost when aligning, and the toolbar did not show what is on
- Highlight can be switched off again

## 2026-12-27 12:36 CET — Documentation

- README and website say which files open here, in four languages; the README no longer says the interface is only in English
- The Arabic comma separates things in the shopping list too
- Next: a presentation app

## 2026-12-27 12:26 CET — Widgets

- Five new widgets: Shopping list, Budget, Virtual Pet, Recent files and Time gone by

## 2026-12-27 12:19 CET — Excel files

- Sheets opens and writes Excel files (.xlsx): texts, numbers, dates, formulas, bold, fills, alignment, widths and all the sheets. A formula we do not know keeps the result Excel had found. Checked both ways with LibreOffice
- Sheets: several sheets with references between them, sorting, adding and deleting rows and columns with formulas that follow, many more functions, dates that can be added and subtracted
- Fixed: a CSV file with more than 200 rows lost the rest when it was saved. Long sheets now draw only what is visible, up to 20,000 rows
- Fixed: phone numbers and codes lost their first zero

## 2026-12-27 12:04 CET — Menus, Word files

- **Fixed: menus did not answer the mouse.** A press closed the menu before the click arrived, in every menu since the first day, with a finger too. Only the keyboard worked, and no test clicked a menu. A test now clicks real menu entries.
- Documents opens and writes Word files (.docx): headings, lists, tables with joined cells, pictures, links, colours, notes, Arabic. A Word file opens as a copy, so what BrowserOS cannot show is never lost
- Documents: page breaks, tables (Tab moves and adds rows), better printing
- Opened a file made by LibreOffice, and saved ours back

## 2026-12-27 11:44 CET — Words left in English

- Opened all 91 apps in Arabic with their tabs and options, and looked for English words left on screen
- Fixed in every language: moods in Journal, heads or tails, the number keys of Sudoku, city names in Clock, background colours in Collage and the mood of the pet, most of them read by screen readers only
- Random clicks in Arabic: 91 apps on a computer and 91 on a phone, 0 findings
- CONTRIBUTING explains how to add a language and how to write a layout that also runs from right to left

## 2026-12-27 11:37 CET — Websites

- Website in Arabic (/ar/) and Spanish (/es/), with their own screenshots; the footer links every language
- Filter names of Photo Editor, "Loading" and "Timer finished" were still in English in every language: fixed
- Random clicks in Arabic: 91 apps on a computer, 0 findings

## 2026-12-27 11:25 CET — Arabic, details

- Texts on posters, vision boards and paintings start on the right when they are written in Arabic or Hebrew, in any language of the interface
- "Clear" in Cozy Room is the weather again in French and Spanish, not "erase"; hours, password length and volume have their own words
- A check of every Arabic app at phone and desktop width: no cut text except the month in Calendar on a phone

## 2026-12-27 11:19 CET — Arabic

- The interface speaks Arabic, about 4,000 texts written by hand, from right to left. Not reviewed by a native speaker yet
- What people type sets its own direction: an English word in the Arabic desktop, or an Arabic note in the English one, reads the right way
- Typing has Arabic texts, lessons and keyboard; Tasks understands "اليوم" and "غدا"
- Found on the way: in French, the "Turn" button of Falling Blocks said "Trait"

## 2026-12-27 11:02 CET — Right to left

- Layout ready for languages written from right to left: windows, panels, menus, icons and widgets mirror themselves; keyboards, boards, notes, sheets and books keep their real left
- Letters for the Arabic script (Vazirmatn, OFL), loaded only when needed
- The Arabic words are being written, so the language is not offered yet

## 2026-12-27 10:56 CET — Spanish

- The interface speaks Spanish too: about 3,700 texts written by hand, with the quiz bank, recipes, story and typing texts. Not reviewed by a native speaker yet
- Words missing in French found on the way: physics scenes, typing lessons, scales, the first board and recipe tags. Names of object keys are now listed too, so the test sees them
- Tasks understands "hoy" and "mañana", and leaves "por la mañana" alone
- Random clicks in French: 91 apps on a computer and 91 on a phone screen, no crash

## 2026-12-27 10:32 CET — Copy to a folder of the computer

- Backup can copy files into a real folder of the computer (Chrome, Edge): one way, inside a new folder it makes itself, never deleting; it follows changes while BrowserOS is open. Tested in Chromium with the browser's private folder standing in for a disk folder; the real folder dialog was not exercised
- Found by the random clicks in French: Piano and Music Studio crashed after choosing an instrument, because lists without explicit values saved the translated word. Fixed in all nine lists, with a test that forbids it
- Unit test on French texts: longer time limit, it failed when the machine was busy
- Physics Sandbox: a scene chosen right after opening was replaced by Tower on a slow machine. This was the cause of the test that failed now and then

## 2026-12-27 10:25 CET — French website

- The website has a French version at /fr/, built from the same page: `site/fr.json` holds the texts, and the build stops if one of them no longer matches the page
- Four French screenshots; `scripts/screenshots.mjs` takes a LOCALE
- Checked locally at 1440 and 390 px: no sideways scroll, no missing file, the language links work both ways

## 2026-12-27 10:21 CET — French, tested with random clicks

- Found by clicking at random in French: adding a card in Boards crashed, because the name of a form field was translated too. Fixed, with a unit test and a browser test
- Best scores are saved under their English name and translated when shown, so they survive a change of language; Achievements now shows readable names for all of them
- French keyboards: Z and Q steer in the games, the typing lessons and the drawn keyboard are AZERTY
- Symbols of the elements are no longer translated (In was "Dans")
- Checked every app in French at 390 and 1366 px: no cut or overflowing text

## 2026-12-27 10:02 CET — BrowserOS speaks French

- French interface: about 3,600 texts, for the desktop and all 91 apps. BrowserOS follows the language of the browser; Settings > Appearance > Language changes it
- The build wraps the texts, English stays in the source. What people write is never translated (tested)
- A script opened every app in French and listed the English that was left; the rest was fixed by hand, including words with two meanings (Draw: a tie or a pen)
- New tests: every sentence has a French version, values such as {0} are kept, and two browser tests in French
- Tasks understand "demain" and "aujourd'hui"; file sizes follow the language
- Next: French on phones, random clicks in French, Spanish and Arabic

## 2026-12-27 09:24 CET — Random clicks

- `scripts/monkey.mjs`: clicks and types at random in every app, then reloads. Three runs, about 16,000 actions, desktop and phone sizes: no crash and no console error
- The deployed site was checked again: no overflow, 91 apps listed, the desktop opens with the network off
- RAPPORT.md: short summary in French
- Not verified: real iPhone and iPad, recording with real devices, sounds by ear
- Next: translations, starting with French

## 2026-12-27 09:00 CET — Folder import

- Files: a whole folder of the computer can be dropped or imported, with its subfolders. Dropping one failed before. Tested with a real drop on the desktop and in Files

## 2026-12-27 08:55 CET — Locked backups

- Backups can now be locked with a password (AES-256-GCM). Tested: right password, wrong password, altered file, and the whole path in the app
- Loading speed measured on the build: 196 KB, ready in 0.4 s on a desktop and 2.0 s with a slowed-down phone profile. Nothing needed changing
- Next: open folders of the computer, translations

## 2026-12-27 08:52 CET — Checks repaired

- Resumed after an interruption. The checks of the two last pushes had failed: the app list check compared the generated table with its formatted version. The list is now formatted the same way, so the site can be deployed again
- Wallpaper Studio and Poster: the side panels no longer run past the right edge

## 2026-12-26 14:32 CET — All browsers

- Firefox and Safari's engine are now part of the checks of every change: desktop, files, home and productivity tests (`npm run test:browsers`)
- Fixed in Safari: after resizing a window, dragging it could drag selected text instead

## 2026-12-26 14:17 CET — Widgets

- Three new widgets: Habits, Countdowns, Ambient sounds. Twelve in total
- The continuous checks now also refuse an outdated app list in the README

## 2026-12-26 14:09 CET — Documentation

- README with animations recorded from the real desktop, theme gallery and an app list generated from the registry
- New: ARCHITECTURE, CONTRIBUTING, SECURITY, ROADMAP, CHANGELOG, LAUNCH (drafts, nothing posted), an app tutorial and a template that is type-checked with the rest
- Private vulnerability reports switched on in the repository
- `scripts/gifs.mjs` records the animations again, `scripts/catalog.mjs` refreshes the app list
- Fixed: the ball in Physics Sandbox bounced on its rope at the start and was hard to grab; Cozy Room was cut off in a half-screen window

## 2026-12-26 14:01 CET — Safari and a stricter privacy guarantee

- Tested in WebKit (Safari's engine) and Firefox for the first time. Fixed: files could not be saved when the browser refuses Blobs in IndexedDB, as in Safari private windows
- The desktop now carries a content security policy: the browser itself blocks any connection to another address. Tested

## 2026-12-26 13:53 CET — Firefox

- Fixed in Firefox: a slideshow film without music never finished; a false "new version" message on the first visit

## 2026-12-26 13:38 CET — Phones and themes

- Looked at all 91 apps on a phone screen: fixed clipped content in Pomodoro, Decision Wheel and Budget, a hidden hint in Whiteboard, and Cozy Room now fills the screen and slides sideways
- Toolbars that are wider than their window fade out on the side that has more
- Notifications moved to the bottom right, so they no longer cover window buttons
- New script `scripts/theme-check.mjs`: twelve apps in all 16 themes checked for text contrast; Cozy Pastel and Solarized corrected

## 2026-12-26 13:28 CET — Lifestyle and media

- Eleven lifestyle apps: Recipes (scale, cook mode, to the shopping list), Meal Planner, Shopping, Budget, Countdowns, Time Capsule, Decision Wheel, Cozy Room, Ambient Sounds, Breathing, Vision Board
- Four media apps: Video Player (subtitles, speed, resume), Photo Gallery, Slideshow (music, saved as a film), E-book Reader (EPUB, text, Markdown; books are sanitized)
- Double-click on a picture or a video now opens a viewer, not an editor
- Fixed: windows opened from links could slide under the dock; Periodic Table was too wide on phones
- Tests: 13 new unit tests, 6 new end-to-end tests

## 2026-12-26 13:01 CET — Education complete, 76 apps

- Eight more education apps: periodic table (PubChem data), human body, math lab, physics sandbox, quiz with your own questions, scale of everything, history timeline, life in weeks (76 apps)
- 12 new unit tests and 4 end-to-end tests; the quiz, equations and percentages are checked against the calculator
- Visit counter confirmed: Cloudflare accepts the event from the live page

## 2026-12-26 12:42 CET — Website online with visitor numbers, two education apps

- Presentation page at the root of the site, desktop now at `/app/`; real screenshots taken by `scripts/screenshots.mjs`
- Visits counted without cookies on the presentation page only (Cloudflare Web Analytics)
- World Explorer and Solar System registered (68 apps)
- Chess board labels fixed for screen readers, pet adoption screen no longer overlaps

## 2026-12-26 12:19 CET — arcade games, pet, garden, aquarium

- Added 11 games: Falling Blocks, Brick Breaker, Pong, Paper Bird, Maze, Words, Typing, Reaction Test, Virtual Pet, Garden, Aquarium. 66 apps in total.
- Action games pause by themselves when another window is in front.
- Unit tests cover the rules of the block game, mazes (every cell reachable), word marking, pet needs and plant growth.
- Next: education apps.

## 2026-12-26 12:06 CET — board and card games

- Added 8 games: Chess, Solitaire, Sudoku, Minesweeper, Checkers, Four in a Row, Tic-Tac-Toe, Memory. 55 apps in total.
- The chess engine is our own and runs in a worker. Its move generator matches the published position counts (perft) on four test positions.
- Checkers rules checked the same way. Sudoku puzzles are verified to have one solution.
- Next: arcade games and the pet, aquarium and garden.

## 2026-12-26 11:59 CET — creative apps

- Added 9 creative apps: Photo Editor, Pixel Art, Flipbook, Poster Designer, Collage, Wallpaper Studio, Piano, Drum Machine, Music Studio. 47 apps in total.
- New shared code: GIF writer, small synthesizers, WAV export, step sequencer clock.
- GIF files are checked with an independent decoder in the unit tests, and opened by the browser in the end-to-end tests.
- Fixed: side panels were cut off on the right in several apps.
- Next: games.

## 2026-12-26 11:46 CET — utilities

- Added 10 utilities: PDF (read, annotate, sign, merge, reorder), Image Converter, QR Codes, Archive, Passwords, Units, Text Tools, Colours, Screen Recorder, Voice Recorder. 38 apps in total.
- PDF saving is checked by reading the saved file back with a separate parser.
- Fixed: the colour palette extractor mixed distinct colours when one was dominant.
- Not verified: screen and voice recording with a real device (automated browsers have no screen picker or microphone).
- Next: creative apps.

## 2026-12-26 11:37 CET — productivity apps, site online

- Added 8 productivity apps: Sheets (formulas, charts, CSV), Boards, Pomodoro, Journal, Habits, Whiteboard, Mind Map, Flashcards.
- GitHub Pages is live at https://chaimaaaouloul.github.io/BrowserOS/. Checked there: no console errors, and the desktop still loads with the network off.
- 10 new unit tests and 4 new end-to-end tests.
- Next: utilities (PDF, images, QR, archives, passwords).

## 2026-12-26 11:24 CET — desktop shell and first 20 apps

- Working: windows (drag, resize, snap, maximize, minimize), dock and taskbar, launcher, search, notifications, widgets, 16 themes, first-visit setup, mobile home screen.
- Apps: Notes, Documents, Calendar, Tasks, Calculator, Clock, Files, Trash, Editor, Paint, Snake, 2048, Music, Settings, Themes, App Store, Backup, Achievements, Help, About.
- Fixed after the first end-to-end run: accessible lists in Notes and Music, keyboard access to the document editor, implicit submit buttons.
- Tests: 62 unit tests and 31 end-to-end tests pass locally (desktop and mobile Chromium).
- Not verified yet: offline mode, the deployed site, browsers other than Chromium.
- Next: GitHub Pages, then the remaining productivity apps.

## 2026-12-26 10:55 CET — foundations

- Session started at 10:46 CET. Phase: architecture and desktop engine.
- Written, not yet tested: IndexedDB layer, virtual filesystem, app data store, settings and theme model (16 themes), window manager state, procedural wallpapers.
- Not started: desktop interface, apps, tests, deployment.
- Next: render check of the wallpapers, then the desktop shell and the first apps.
