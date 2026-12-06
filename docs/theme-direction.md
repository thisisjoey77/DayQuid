# Theme direction

Follow the [DayQuid design system](design-system.md) for shared interface rules.

Use the existing theme IDs and tokens in [themes.css](../app/themes.css) and the scoped treatments in [immersive-themes.css](../app/immersive-themes.css). Work on one theme and one screen first. Review a populated month on desktop and phone widths, then try keyboard focus, day navigation, Full and Minimal tag display, and reduced motion. Keep the calendar hierarchy, tag colors, and controls legible on the busiest days.

Keep the immersive background on the signed-in shell so it carries from the calendar into Organize, Subscriptions, and Settings. Use the same artwork in the Appearance preview. Define the shape of navigation tabs and controls on their base styles so hover, focus, and selected states follow the same silhouette. Check an inactive tab on hover and by keyboard on each theme.

Keep Appearance headings inside the padded panel and associate each heading with its radio group. Test upward scrolling at the top of the page so the wallpaper stays below the navigation bar during overscroll.

## Y2K

Use the industrial design of a portable MiniDisc player from around 2001 as the reference. Think translucent indigo polycarbonate with a real wall thickness, a machined aluminum jog wheel, soft specular highlights, and tight seams. The [original player-shell artwork](../public/y2k-player-shell.webp) sets the material and lighting direction. Its quiet center sits behind the calendar while the wheel and housing stay visible at the edges.

Treat the month view as a pearl-colored insert set into that shell. Use an inset weekday strip, hard-edged grid lines, and lavender control wells. Use compact sans-serif text for controls and monospaced tabular figures for the display. Leave most cells quiet so the date highlight and actual spending stand out. Keep the wallpaper still and omit decorative rings, floating globes, and simulated labels.

## Frutiger Aero

Use the [glass-meadow artwork](../public/aero-glass-meadow.webp) as the atmosphere. The low horizon and open blue sky keep the center calm. A single lens catches the light at the lower edge. Use milky blue-green panels, crisp glass rims, and green for the primary action and current date. The optional motion is a soft change in reflected light near the lens.

## Pulse

Use the [graphite analyzer artwork](../public/pulse-analyzer.webp) as the atmosphere. Build the UI from matte instrument panels, inset grids, and monospaced figures. Let cyan communicate focus, selection, and measured values. The optional motion is a low-intensity light change at the calibration rail. Turning it off or using reduced motion leaves the same static composition.
