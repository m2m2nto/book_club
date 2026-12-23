# Intent: Put the book club app online

Status: confirmed 2026-12-23

- **Outcome:** The app runs on the club admin's existing Vercel account and becomes the one place for the club's books, dates and archive.
- **User:** The admin and the members, about 15 people in all. They join through invite links sent on WhatsApp.
- **Why now:** The club chooses next year's books at the end of the year. The 2027 list is due now, and today it would end up in WhatsApp and Excel again.
- **Success:** In January 2027, the 2027 books and meeting dates are in the app, members can sign in and see them, and each proposer can add notes on why they chose the book, the author and anything else useful.
- **Constraint:** No extra cost, so free tiers only, and no server to look after.

## In scope

- Moving the app to Vercel with a hosted database
- A notes section on each book, written by its proposer as text with links, visible to all members
- Planning a full year of meetings without every book showing as "reading"

## Out of scope for this phase

- Email, including automatic meeting reminders (phase 2)
- Attaching files to notes
- Choosing several books in one vote. The admin enters the 2027 books once they are chosen. Look at this before the next yearly selection.
- Importing the Excel history. The archive starts empty and past books are added by hand.
- Chat, which stays in the WhatsApp group for good
