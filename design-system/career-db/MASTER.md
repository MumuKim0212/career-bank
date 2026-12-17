# career-db Design System

## Product direction

A calm, practical workspace for turning a person's own career evidence into application answers. Keep the interface trustworthy and easy to scan. Visual hierarchy comes from spacing, typography, and restrained green accents rather than decorative effects.

## Layout

- Main content max width: 1040px; centered on desktop.
- The page follows the work sequence: page title, progress, question, experience list and selected-experience summary.
- Desktop content uses a wide experience column and a narrower summary column (about 1.6:1).
- On narrow screens, stack content in one column and keep the selected summary before the list.
- Use consistent 8px spacing increments; give major sections 24–32px separation.

## Color and typography

Use `tokens.css` as the source of truth. The base is a light cool neutral (`#f5f7f3`) with white surfaces, dark green primary (`#3d7254`), dark text, and muted gray supporting text. Use green for the primary action and selected state. Avoid gradients and additional accent hues. Styles reference colors only through `var(--color-*)`; add a token instead of writing a hex value.

Use DM Sans for interface text and DM Mono only for small metadata labels. Prefer clear Korean system fallbacks. Body text is 13–15px, metadata 10–12px, section titles 18px, and page title 28px.

## Components

- **Progress:** Three sequential steps; completed and current states use text and color, not color alone.
- **Question panel:** White surface, subtle border, 10px radius. Keep the question itself prominent and metadata secondary.
- **Experience option:** Entire row is a button. Selected rows use a green border and check indicator. Hover changes border only; avoid lift or glow.
- **Selected summary:** Shows count, chosen experience names, matching competencies, and one primary action.
- **Primary button:** Green fill, white text, minimum 44px target height, one per screen.
- **Focus:** Visible 2px green outline with 3px offset. Respect keyboard operation and reduced motion.

## Interaction and content

- Use short, task-specific headings. Avoid duplicating the heading in the section title or helper text.
- Show source-backed experiences and explain why selected items are useful in one concise line.
- Keep hover transitions under 200ms and limited to meaningful state changes.
- Do not use emoji as icons, decorative gradients, glass effects, or motion without feedback value.

## Source

The selected direction is concept 01, “차분한 작업대”, refined to shorten the heading to “경험 선택” and label the list “내 경험”. Tokens are implemented in `tokens.css`; the current reference screen is the experience choice step in `src/app/cover-letters/[id]/page.tsx`.

## Application shell

The same tokens apply to secondary pages: persistent top navigation, a centered 1040px reading column, white bordered form/list surfaces, consistent inputs and buttons, and visible keyboard focus. Keep existing server-side data fetching and server actions; use client components only for controls that need local state.
