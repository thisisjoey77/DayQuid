# DayQuid design system

The calendar is the reference for everyday controls. Keep dates, amounts, payees,
and actions easy to scan. Use this guide for shared interface decisions and the
[theme brief](theme-direction.md) for Y2K, Frutiger Aero, and Pulse.

## Layout and hierarchy

- Use the shared page gutters and width from `.page`. Use the narrower `.tags-page` width for Organize label lists. Use the full shared page width for boards such as Payee categories. Let controls wrap at phone widths and keep the same reading order.
- Align related actions in one toolbar and use the same control height. Keep **Import CSV** with the calendar’s other actions. Give a page-level tool a labeled secondary action in the page heading.
- Keep sliding tabs for peer views. **Categories**, **Payees**, and **Tags** describe label types. Open tools like **Payee categories** on their own page from the Organize heading and provide a visible way back.
- Use Inter through the app layout. Follow the existing page heading, section heading, label, and small muted text styles. Use tabular figures where the calendar theme already calls for them.
- Prefer the space and grouping already used by settings panels, Organize cards, and the calendar. Use borders and surface changes to communicate grouping. Keep one visually primary action per form or review.

## Controls and geometry

| Element | DayQuid pattern |
| --- | --- |
| Primary or secondary action | Use `.btn` and add `.primary` for the primary action. Use a link for navigation and a button for an in-place action. The desktop baseline is 34 px high. Increase the touch target where a compact control would be hard to tap. |
| Single-choice menu | Use [OptionSelect](../components/OptionSelect.tsx) for app-owned choices. Keep the chevron inset with the shared dropdown spacing and give the label room to truncate. Match the trigger and popup widths and keep the menu scrollable. |
| Category | Use [TagSelect](../components/TagSelect.tsx) for ledger categories. It shows the same colored chip, chevron, focus state, and menu as the calendar. Show **Uncategorized** when a tool can explicitly clear a category. |
| Payee | Use [PayeeField](../components/PayeeField.tsx) for one payee and [LabelPicker](../components/LabelPicker.tsx) for searchable multi-select. Reuse the same chips as the calendar and filters. |
| Context tags | Use the shared context picker and keep multiple selections visible. Context tags, payees, and categories have separate jobs. |
| Label chip | Use [Chip](../components/Chip.tsx). Keep compact label geometry and the saved foreground and fill. Truncate long bank descriptions in dense boards and keep the full text available. |
| Panel and dialog | Use the existing bordered cards, `.settings-panel`, and `.glass-dialog`. Standard controls that already have rounded geometry generally use 8 px, cards around 10–14 px, and glass dialogs 20 px. Follow the reference component’s exact shape. Preserve each theme’s geometry overrides. |

Keep logos and action icons from shrinking next to text. Preserve the logo’s
aspect ratio when fitting it into a square and use a square canvas for browser
and home-screen icons.

A control that fills a rounded card must follow the card silhouette when hovered,
pressed, or selected. Clip the fill at the card edge and keep keyboard focus
visible with an inset outline. Check empty cards as well as populated cards.

Use shared theme tokens such as `--bg`, `--soft`, `--line`, `--text`,
`--muted`, and `--accent`. Reserve `--danger` and the danger button treatment
for consequential actions. Keep payee colors distinct from interaction states.
Default merchant colors apply to new labels. An existing payee keeps its colors
until the user chooses **Use default colors**.

## Workflow and copy

- Put clear labels on controls. Omit paragraphs that repeat what a picker, button, or heading already communicates. Keep short status, empty, and error messages where they explain what happened or how to recover.
- Use visible text with a gear or utility icon when the destination would otherwise be unclear. Decorative icons are hidden from assistive technology.
- Offer search and tap for bulk use on any device. Keep drag-and-drop optional with a keyboard-accessible file picker. On CSV review, make the chosen filename, selection total, and approval action easy to find.
- Show the recognizable payee first in Payment Inbox and keep the bank description available for review. Respect individual edits when applying a correction to similar rows.
- Preview bulk changes with the destination and the affected records. Keep the consequences visible in the review dialog, especially effects on subscriptions. Use a distinct destructive action for deletes, and show undo where DayQuid can safely restore the change.

## Public landing page

Use Inter, solid surfaces, and the DayQuid accent for the main action. Show
actual DayQuid screens with sample payments in the product tour. Capture
desktop and phone layouts from the app and keep walkthrough controls clearly
separate from the captured screens. Keep transitions brief and respect
reduced-motion settings.

## Verification

Compare a new flow with its closest existing surface. Check laptop and phone
widths, long labels, open menus near viewport edges, chevron padding, horizontal overflow, and pointer and keyboard
interaction. Check hover and focus on selected controls, disabled states, Escape
and dismissal, save errors, and reduced motion. Use the [theme brief](theme-direction.md) when changes affect its
immersive themes. Use a populated calendar to confirm shared controls still fit
the existing layout.
