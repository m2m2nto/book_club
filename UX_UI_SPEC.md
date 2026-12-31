# UX/UI Spec: Book Club Manager

This is the living UX/UI reference for Book Club Manager.

Use this file when designing or implementing new features so the product stays visually consistent, interaction patterns stay predictable, and the app continues to feel cohesive as it grows.

This spec complements `SPEC.md`:
- `SPEC.md` defines product behavior and acceptance criteria.
- `UX_UI_SPEC.md` defines visual, interaction, layout, feedback, and motion standards.

---

## 1. Chosen Creative Direction

### Direction
**Shelf**

Book covers lead. The app looks like a bright shelf of books: large covers, flat colour fields, rounded shapes, and one heavy, friendly typeface.

It should feel:
- warm and lively
- easy to recognise at a glance
- simple enough to use without learning it

It should not feel like:
- a dashboard or an admin console
- a vintage library
- a children's app: the shapes are playful, the words are plain

---

## 2. Design Principles

- **Covers before lists.** Where members browse or choose books, show covers. Use rows with small covers where a line needs an action or a number beside it.
- **One colour field per page.** It holds the title and, on Home, everything about the next meeting. The rest of the page is white.
- **Titles are always written in text too.** A cover may be too small to read, so it is never the only place a title appears.
- **Content over chrome.** Separate things with space before adding a box.

---

## 3. Colour

Tokens live in `packages/client/src/index.css`. Do not write colours in components.

| Use | Token | Value |
|---|---|---|
| Text, primary buttons, selected choices, the shelf | `--color-accent-primary` | plum `#33103f` |
| Page | `--color-canvas-default` | white |
| Panels and forms | `--color-canvas-subtle` | pale lilac `#f6eef8` |
| "For organizers" panels | `--color-surface-tint` | pale yellow `#fff3c4` |
| Meetings, sign-in | `--color-field-pink` | `#ff9db5` |
| Questions: votes, date polls and orders | `--color-field-sun` | `#ffd84d` |
| Everything else | `--color-field-sky` | `#8fd3f0` |

Yellow also marks the current menu item, and tags. Red and green are only for errors and success. Text on a colour field is always plum.

---

## 4. Colour Fields

Use the `field` class with `field--pink`, `field--sun` or `field--sky`, or the `tone` of `Page`. Fields run edge to edge on phones and become rounded panels on wider screens.

---

## 5. Book Covers

`BookCover` shows the Open Library cover. Without one it draws a cover from the title: a set of colours, a simple picture, and the title. The same title always gets the same drawing.

- Next meeting: large covers standing on the shelf.
- Books and "Books for later": a grid of three on most phones and five on wide screens.
- Voting: a grid of two on phones and three on wide screens.

---

## 6. Typography

Gabarito for everything. Hierarchy comes from size and weight:

- Page title: 34 to 48px, extra bold
- Section title: 24px, extra bold
- Book titles and buttons: 16 to 18px, bold
- Body: 16px
- Smallest text: 14px

Use sentence case. Do not use small tracked capitals.

---

## 7. Spacing System

## 7.1 Spacing goals
Spacing should create:
- calm
- hierarchy
- compositional rhythm
- easier scanning
- visual confidence

The interface should feel intentionally paced, not merely padded.

## 7.2 Spatial rhythm model
Think of the UI in four spacing layers:

### A. Micro spacing
Used between closely related elements.
Examples:
- label to input
- icon to text
- title to metadata
- stacked controls inside one compact group

### B. Component spacing
Used inside a card, form block, or module.
Examples:
- spacing between fields in a form
- padding inside a toast
- internal space in a list item

### C. Section spacing
Used between content groups on a page.
Examples:
- header to featured block
- featured block to supporting grid
- section title to cards/list below

### D. Page spacing
Used for large vertical rhythm and overall canvas composition.
Examples:
- top page padding
- space between major page zones
- bottom breathing room

These layers should feel proportional to each other.

## 7.3 Spacing rules by context

### Page headers
Page headers should breathe.
- generous top spacing
- clear separation between title and following content
- support text should sit close enough to feel connected, but with enough room to stay readable

### Sections
Sections should not collapse into each other.
- each section must have a clear start
- vertical rhythm between sections should be larger than rhythm inside a section

### Cards and content modules
Modules should have room to feel curated.
- avoid cramped padding
- avoid multiple nested padded boxes when one container can suffice
- if a card contains many elements, internal grouping must be visible through spacing

### Forms
Forms should feel composed, not dense.
- enough spacing between fields to reduce anxiety
- label/input pairs should feel tightly related
- major actions should have visual room around them

### Lists and tables
Lists should be readable without heavy separators.
- use row padding generously
- rely on whitespace and alignment first
- use dividers sparingly and lightly

## 7.4 Density guidance
Default density should be **comfortable**.

Use more compact density only when:
- the content is tabular
- the user is scanning repeated data
- the screen is utility-heavy

Even then, maintain clarity and calm.

## 7.5 Alignment discipline
Spacing works only if alignment is strong.

Rules:
- align titles, actions, and content edges intentionally
- avoid near-alignments that look accidental
- keep shared gutters across sibling modules
- preserve rhythm across responsive breakpoints

---

## 8. Layout Principles

## 8.1 Composition over grid rigidity
The interface should feel composed rather than mechanically boxed.

Use layouts that allow:
- featured content to breathe
- supporting content to recede
- asymmetry when helpful
- rhythm across a page

### 8.2 Default page structure
Most pages should follow this order:
1. page header
2. featured content or key action zone
3. primary content region
4. secondary content region
5. utility/history region

Not every page needs all five layers, but priority should remain visible.

### 8.3 Canvas behavior
The page canvas should feel open.

Use:
- generous outer margins
- disciplined max-widths
- clear column behavior on large screens
- lighter framing around content

### 8.4 Responsive layout behavior
On smaller screens:
- preserve hierarchy first
- reduce columns before reducing breathing room too aggressively
- maintain readable line lengths and touch targets
- preserve clear section separation

### 8.5 Modular asymmetry
Where helpful, allow one module to be featured visually while others remain quieter.

Examples:
- one large hero card paired with smaller utility blocks
- a wide main content pane with a narrower supporting rail
- a featured book above a calmer supporting list

This helps the app feel lively rather than dashboard-like.

---

## 9. Core Component Guidance

## 9.1 Buttons
Buttons should feel deliberate and tactile.

### Primary buttons
Use for the single most important action in a view.

Style intent:
- plum fill
- fully rounded
- bold label
- no shadow

Interaction intent:
- hover: slight lift or tonal brightening
- press: subtle compression
- focus: clear but soft ring

### Secondary buttons
Use for supporting actions.

Style intent:
- white with a thin plum-grey border
- quiet appearance
- clear readability

Interaction intent:
- hover: soft tonal wash
- no harsh inversion

### Ghost/text buttons
Use for tertiary actions.

Style intent:
- minimal chrome
- typographic presence rather than box presence

Interaction intent:
- subtle hover tint, underline, or movement

### Button rules
- one clear primary action per region where possible
- avoid multiple competing loud buttons in a single block
- preserve calm through consistency

## 9.2 Inputs and forms
Inputs should feel polished, clear, and easy to approach.

Style intent:
- bright field surface
- a border that is easy to see
- a clear plum focus ring
- readable labels above fields

Form spacing intent:
- fields grouped by meaning
- sufficient room between field groups
- helper and validation text close to the relevant field

Rules:
- do not overload forms with long instruction text
- placeholders should not carry critical meaning
- destructive actions should be visually separated from save actions

## 9.3 Cards and panels
Cards should support composition, not dominate it.

Style intent:
- flat pale surface, no shadow
- generous padding
- limited decorative styling

Use cards when they clarify grouping or elevate content.
Do not wrap every single thing in a card by default.

## 9.4 Lists
Lists should feel open and scannable.

Rules:
- use whitespace to separate rows
- avoid dense visual dividers unless the list is highly data-heavy
- keep titles and metadata aligned predictably
- actions should reveal clearly without cluttering the row

## 9.5 Tables/admin lists
Admin tables may be slightly denser, but should still follow the same restraint.

Rules:
- keep headers light but legible
- preserve row height for readability
- use subtle status styling
- avoid dark stripes or aggressive borders

## 9.6 Badges and status indicators
Statuses should be calm and useful.

Rules:
- use the yellow `tag` for states members see
- rely on text clarity over loud color blocks
- maintain consistency for survey, meeting, and book states

## 9.7 Toasts and inline feedback
Feedback should be visible but elegant.

Toast intent:
- float in softly
- remain readable and concise
- support optional action link/button
- disappear without feeling abrupt

Inline feedback intent:
- used when feedback must stay attached to a form or module
- visually secondary to the main content
- clear, not alarming

---

## 10. Motion and Transition System

Motion should make the app feel curated, not animated for animation’s sake.

## 10.1 Motion principles
Use motion to:
- guide attention
- reinforce hierarchy
- communicate continuity
- reward successful interaction

Avoid motion that:
- delays user tasks
- loops distractingly
- competes with reading
- feels playful in serious admin moments

## 10.2 Motion personality
Motion should feel:
- precise
- light
- restrained
- lively
- composed

## 10.3 Key motion patterns

### Page entry
Pages should reveal with minimal sequencing.
- page header first
- supporting content next
- list/cards afterward with little or no visible stagger

### Page transition
Route changes should use a short fade or very small fade/translate pattern.
The feeling should resemble quiet continuity between layouts, not an overt transition effect.

### Hover lift
Interactive cards and book covers may lift slightly on hover.
This should be subtle, minimal, and almost imperceptible.

### Press feedback
Buttons should compress slightly and rebound cleanly.

### Success feedback
Toasts and successful state confirmations should feel like a soft arrival, not a loud interruption.

## 10.4 Motion restraint rules
- keep dense admin forms mostly quiet
- reduce animation if it risks harming clarity or speed
- prefer opacity, color, and tiny translate changes over expressive transforms
- support reduced-motion accessibility preferences

---

## 11. Page-Level Design Guidance

These pages serve the usage story in `SPEC.md`: an occasional member, on a phone, who never has to learn the app. 

## 11.0 Every page
- The menu is always visible: Home, Books, and Manage for admins. It sits at the bottom on phones and at the top on wider screens.
- The title says what the page is or asks. No slogans, and no text about the design.
- The thing a member came for is on the first phone screen.
- Dates read like "Wed 13 January", never `2027-01-13`.
- Admin tools sit in one box, "For organizers", apart from what members use.

## 11.0a Welcome page
The one page made to impress: a pop-up book that turns its pages as visitors scroll, in the app's colours, typeface and drawn covers. The rules on motion, slogans and one colour field do not apply here. With reduced motion, pages change without moving.

## 11.1 Login page
Only the form, with a way to reset the password.

## 11.2 Home
In this order: what needs an answer (including a question about the member's suggestion), the next meeting with its covers and RSVP, later meetings, books for later. Answered votes, polls and orders shrink to a link for changing them.

## 11.3 Books pages
The reading list first, then book orders, then books read by year. Covers in a grid, with the title, author, month, and proposer below. The year, pages, and description are on the book's own page.

## 11.4 Yearly session
One page that changes with the stage: suggesting, voting, settling a tie, result. Members vote by choosing points under a cover; a book with points turns plum. Giving a number to another book moves it. While voting, the count ("2 of 5 books chosen") and the save button stay in view.

## 11.5 Dates and meetings
A date poll is a list of dates to tap. A meeting shows its books, the RSVP, and who is coming by name.

## 11.5a Book orders
One list of books to tick, with the number of copies and the names under each, so choosing and seeing who wants what are the same page. "Nothing for me" sits beside the save button. After the deadline the list stays without the boxes. Changing the order is in one box at the end, only for those who can.

## 11.6 Manage
Meetings, the yearly session, suggestions to decide on, members, and backup. Actions that cannot be undone ask first.

## 11.7 Suggestions
Two lists, the member's own and the club's, below one button. The chat reads like messages: the member's in plum on the right, the assistant's pale on the left, an organizer's in yellow. The message field stays in view. The summary is the only outlined card, and holds the one main action.

An organizer reviews one on a single page: the chat, folded; the text that will become public, in editable fields; then the decision, in a yellow box. Asking and declining open a form there. After approval, the page shows the command to copy.

---

## 12. Feedback, Empty States, and Microcopy

## 12.1 Feedback tone
Feedback should be calm, direct, and useful.

Use language like:
- “Saved your rating.”
- “Created survey.”
- “Could not save your RSVP.”

The tone should read like a short, plain note: calm, direct, and unembellished.

Avoid:
- overly technical language
- exclamation-heavy celebration
- vague confirmations

## 12.2 Empty states
Empty states say plainly what will appear.

They should:
- feel spacious
- be encouraging without sounding childish
- provide one clear next step
- avoid clutter or too many calls to action

## 12.3 Contextual guidance
Guidance should be integrated and concise.

Use:
- short supporting lines
- contextual helper text
- one next action when possible

Avoid:
- giant instruction paragraphs
- repetitive help text across every component

---

## 13. Accessibility and Usability Rules

Bright colours must still be accessible.

### Accessibility requirements
- maintain sufficient text/background contrast
- ensure focus states remain obvious on white and on every colour field
- preserve readable text sizes for metadata and helper text
- support keyboard navigation across forms, lists, dialogs, and toasts
- support reduced motion preferences

### Usability requirements
- primary actions must remain visually clear
- light surfaces must not reduce field discoverability
- whitespace must not create ambiguity about grouping
- decorative motion must never block task completion

---

## 14. Checklist for UI Changes

- Uses the tokens, `Page`, `BookCover`, and the existing classes before adding new ones.
- Has one colour field and one clear main action.
- Works at 320px wide without sideways scrolling, and nothing hides behind the bottom menu.
- Keeps text contrast at 4.5:1 or better, and touch targets at least 44px high.
- When decoration and clarity conflict, chooses clarity.
