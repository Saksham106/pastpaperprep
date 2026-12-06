# Sidebar + mobile tab bar research (2026-12-05)

Scope: left sidebar for signed-in students (236px, collapses to 64px rail; phone bottom tab bar). Method: WebSearch/WebFetch only, no logins.

Confidence tags: [official] = first-party doc or changelog; [spec] = component library docs; [secondary] = third-party write-up or community, treat as a range, not a fact. Several first-party pages (Material 3 site, Apple HIG, GitLab Pajamas) render client-side or require auth and returned no body, so Material numbers come from the Material Components Android docs and Apple numbers from the older iOS HIG mirror plus WWDC25 coverage. Duolingo, Canvas, Khan, GitHub, Stripe, Spotify, YouTube and Google Classroom pixel values were not available from any official source; where cited they are secondary.

## 1. Widths and sizes

1. Expanded sidebar 240-280px; 236px is at the low edge, fine for short labels (Home, Practice, Papers, Notes). Keep labels under ~22 characters at 14px. [secondary] https://www.setproduct.com/blog/sidebar-navigation-ui-design
2. Carbon's official left panel is 256px, rows 32px high, 16px side padding, 16px icons. [official] https://www.carbondesignsystem.com/building-blocks/core/components/ui-shell-left-panel/specifications (via search summary)
3. Collapsed rail 56-72px; a 40px square target with 20px icon fits a 56px rail with 8px side padding. 64px is inside the range. [secondary] https://www.setproduct.com/blog/sidebar-navigation-ui-design
4. Reference rails in the wild (all [secondary]): shadcn/ui 16rem expanded / 3rem icon mode, Cmd/Ctrl+B toggle, state in a cookie (setproduct above); YouTube mini guide 72px, full guide 240px, drawer below 936px (https://github.com/AksharP5/yt-music-gpui/pull/206); Claude.ai rail ~48px, ChatGPT ~52px (https://github.com/rycpot/userscripts-public/pull/53).
5. Material 3 navigation rail: 80dp wide (96dp in M3 Expressive), item min height 60dp (64dp), icon 24dp, active indicator pill 56x32dp, 4dp between indicator and label, one-line labels, 3-7 destinations when collapsed. [spec] https://github.com/material-components/material-components-android/blob/master/docs/components/NavigationRail.md
6. Item height: 32-36px for desktop pointer UIs, 44-48px where touch matters. Icons 16-20px expanded, 20-24px in rail. Labels 14px weight 500. [secondary] setproduct link above. Because students use tablets, pick 40px rows (44px under a `(pointer: coarse)` query).
7. Section labels: 11-12px, uppercase or small-caps, ~60% contrast, 16-24px gap between groups. "Yours" and "Subjects" fit this. [secondary] setproduct link above. In the 64px rail replace the label with a 1px divider, don't show text.
8. Nesting max 3 levels; you need 1. Favorites/pinned lists 3-7 items; your 2-6 pinned subjects is in range. [secondary] setproduct link above.
9. Colour dots 6-8px for status. Use 8px for subject dots; in the rail swap to a 20px icon tile tinted with the subject colour so the dot is not the only cue. [secondary] setproduct link above.

## 2. Clutter threshold

10. Primary nav 4-8 items. A sidebar suits 7+ destinations; 3-6 suits a top bar. You have 4 primary + 2 "Yours" + subjects = 8 fixed rows + subjects, so group labels earn their place. [secondary] setproduct link above.
11. When things overflow, fix in this order: prune by permission, collapsible groups, search, "More" popover. Cap Subjects at 6 and add "All subjects" as a final row rather than growing the list. [secondary] setproduct link above.
12. Linear lets users hide and reorder sidebar items (Apr 2025) and choose count vs dot for unread. Don't build customisation; do make the pinned-subject list editable. [official] https://linear.app/changelog/page/6 (summary via search; direct changelog URL 404s)
13. Slack's 2023 rail kept just Home, DMs, Activity, Later, More plus Search and Create, with profile at the bottom, and pushed the rest into "More". Same idea: rare things go behind one overflow row. [secondary] https://designcompass.org/en/2023/08/14/slack-redesign/

## 3. States and focus

14. Active item: tinted background plus bolder label plus `aria-current="page"`. Carbon bolds the current link; M3 uses a pill indicator; never rely on colour alone. [official] https://www.carbondesignsystem.com/building-blocks/core/components/ui-shell-left-panel/accessibility
15. Hover: a lighter neutral tint than active; no movement. (Convention across all above; no single source.)
16. Focus ring: solid 2px outline, offset so it is not clipped by the sidebar's overflow, at least 3:1 contrast against the change. WCAG 2.2 AAA 2.4.13 sets the 2px perimeter / 3:1 bar; aim for it. [official] https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html
17. Rail rows keep the full 40px target even when only the icon shows. WCAG 2.2 AA minimum is 24x24 CSS px; 44x44 is the enhanced target. [official] https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html

## 4. Collapse behaviour

18. Toggle: Linear's sidebar collapses with the `[` key, a click on the sidebar border, or the command menu; expands with `[`, or the top-left sidebar icon. [official] https://linear.app/changelog/unpublished-collapsible-sidebar
19. Notion toggles with Cmd/Ctrl+`\` or the `<<`/`>>` buttons, drag the right edge to resize. [official] https://www.notion.com/help/navigate-with-the-sidebar
20. Use a visible toggle button, not only a shortcut. Hidden/off-canvas sidebars need an edge button. Place it at the top of the sidebar next to the logo, the Linear/Notion location. [secondary] setproduct link above.
21. Remember state per user and per device (localStorage plus a cookie so the server renders the right width and avoids a layout jump). [secondary] setproduct link above (shadcn cookie).
22. Tooltips on rail icons: show on hover and keyboard focus, label text only, ~300ms delay; truncated labels in the expanded state get a tooltip too. [secondary] setproduct link above.
23. Hover-peek (collapsed rail expands as an overlay): open after 150-300ms, close after ~300ms grace, overlay does not push content. Optional for v1; Carbon's rail variant expands on hover and on keyboard focus. [secondary / official] setproduct link; Carbon accessibility link above.
24. Animation 150-250ms ease-out on width. Honour `prefers-reduced-motion` (set duration to 0). WCAG lists C39 (the CSS media query) as the technique. [official] https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
25. Tablet widths: Canvas collapses its global nav to icons automatically on tablet screens. [secondary] https://community.instructure.com/en/instructure/kb/articles/662861-how-do-i-use-the-global-navigation-menu . YouTube stays mini-only below 936px. Suggested breakpoints from setproduct: 1280 / 1024 / 768; sidebar hidden below 768px. Plan: >=1100 expanded, 768-1099 rail, <768 tab bar.
26. Combined rail + panel under 320px total; the content area should keep at least 640px at 1280px screens. [secondary] setproduct link above.

## 5. Account and profile

27. Account sits at the bottom-left of the sidebar: avatar, name, chevron; the menu opens upward. This is the ChatGPT/Claude/Slack pattern (Slack puts profile at the rail bottom). [secondary] https://github.com/wilsonborba/cortex/issues/52 , https://designcompass.org/en/2023/08/14/slack-redesign/
28. Menu contents: Plan & credits, Settings, Dark mode, Sign out last, separated by a divider. Keep it to 4-5 rows. (Convention; no single official spec, so treat as design choice.)
29. Collapsed rail: avatar only, same menu, tooltip with the name. [secondary] https://github.com/buildinternet/uploads/pull/1396

## 6. New features and upgrade prompts without clutter

30. One create/primary button per sidebar at most; you need none. [secondary] setproduct link above.
31. Upgrade banners: 2 lines, dismissible, hidden for 30 days after dismissal. Better: a single "Plans" row at the foot for free users (your plan) and no banner. [secondary] setproduct link above.
32. "New" markers: small dot or short badge, 6-8px dot / 18-20px badge, cap counts at "99+", clear on first visit to the item. Apple: badge to say a section has new info "without being intrusive". [secondary / official] setproduct link; https://codershigh.github.io/guidelines/ios/human-interface-guidelines/ui-bars/tab-bars/index.html
33. Never remove or disable a nav item for a plan state; explain inside the page instead (Apple: keep all tabs enabled). Show Plans only for free users, but keep gated destinations visible. [official] Apple HIG link above.

## 7. Mobile tab bar

34. 3-5 tabs on phone; Material 3 navigation bar is 3-5 destinations, Apple 3-5 on iPhone. Use 5: Home, Practice, Papers, Notes, Me (Progress/Worksheets/Subjects/Plans/Account behind it, or a "More" sheet). [spec / official] https://github.com/material-components/material-components-android/blob/master/docs/components/BottomNavigation.md ; Apple link above.
35. Always show labels. Material's default hides non-selected labels at 4+ items, but NN/g calls labelling icons a best practice, and Apple's guidance pairs icon and short label. Set labels always visible. [spec / official] NN/g https://www.nngroup.com/articles/mobile-navigation-patterns/
36. Height: M3 bar is 64dp in Expressive (80dp in original M3), 24dp icons, 56x32 indicator, 4dp icon-to-label gap, one-line labels. Use 56-64px plus `env(safe-area-inset-bottom)` padding; 11-12px labels. (Duolingo's web mobile bar uses 11px bold labels, secondary: https://oh-my-design.kr/design-systems/duolingo ) [spec] BottomNavigation.md link above.
37. Each tab at least 44x44 (Apple) and 48dp (Material). WCAG minimum 24px. [official] target-size link above.
38. Avoid a "More" tab for primary destinations: Apple says it needs extra taps and is a poor use of space. Name the fifth tab for what it holds ("Me"), not "More". [official] Apple HIG link above.
39. Hide on scroll: NN/g says tab bars stay visible while scrolling. iOS 26 offers an optional minimise-on-scroll (`tabBarMinimizeBehavior = .onScrollDown`) that re-expands on scroll up. Recommendation: keep it fixed for a study app; revisit only on long reading pages. [official / secondary] https://www.createwithswift.com/making-the-tab-bar-collapse-while-scrolling/
40. Vercel's 2026 redesign moved tabs into a resizable, hideable sidebar on desktop and a floating bottom bar on mobile for one-handed use, items ordered by usage frequency. Order yours by usage: Home, Practice, Papers, Notes. [official] https://vercel.com/changelog/dashboard-navigation-redesign-rollout.md

## 8. Accessibility

41. Use `<nav>` with a unique `aria-label` per landmark, and leave the word "navigation" out ("Main", "Mobile tabs"). Same links in two navs share the same label. [official] https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/ ; Atlassian: https://atlassian.design/components/side-navigation/usage
42. Current page: `aria-current="page"` on the link. [official] https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/examples/disclosure-navigation/
43. Collapse toggle is a `<button>` with `aria-expanded` and `aria-controls` (and a text name that does not change when state flips). Group disclosures (Subjects) the same way. Do not use `role="menu"` for site navigation. [official] APG disclosure link above.
44. Escape closes the account menu and returns focus to its trigger; leaving the region closes it. [official] APG disclosure link above.
45. Carbon: sidebar items are plain links in nested `<ul>`; sub-menus are buttons with `aria-expanded`. Rail variant expands on focus as well as hover so keyboard users get labels. [official] Carbon accessibility link above.
46. Provide a skip link to main content before the sidebar; keep DOM order sidebar first, then main. (WAI landmarks note landmarks are skip-link targets.) [official] landmark-regions link above.
47. Skeletons only when the loaded layout is known; match row sizes to avoid jump. [official] Atlassian link above.

## 9. Page content width with a sidebar

48. Cap main content at ~1200-1280px, centred (up to 1440 for data-dense views); cap prose at 65ch; let card grids and tables use the container. [secondary] https://www.uiuxatlas.com/lessons/typography/line-length-and-the-ch-unit/ and https://artofstyleframe.com/blog/readable-line-length-vertical-rhythm-ui-text/
49. Duolingo-style learning surfaces use a ~600px centre column with side rails at desktop widths, so narrow reading columns inside a wide shell are normal. [secondary] https://oh-my-design.kr/design-systems/duolingo
50. Keep >=640px content at 1280px viewport: 1280 - 236 sidebar = 1044 available, fine; at the 64px rail you gain ~172px. [secondary] setproduct link above.

## Not found / caveats
- No official pixel specs for Duolingo, Khan Academy, GitHub, Stripe, Google Classroom, Spotify web. GitHub's own nav changelog was not located. Khan's 2026 "Reimagined" student navigation is documented only in support posts (https://support.khanacademy.org/hc/en-us/articles/46056261189773) and its forum reports the unit sidebar was removed, a reminder to keep a clear way back to the course.
- Canvas collapses to icons via a bottom arrow and auto-collapses on tablets; width unconfirmed.
- Google Classroom's drawer groups Home / Calendar / To-do, an "Enrolled" list of classes, then Archived and Settings; per-class colour use in the drawer was not confirmed. Source: https://www.customguide.com/google-classroom/classroom-navigation
- Material 3 site and Apple HIG pages returned no text; numbers come from the Material Components docs and older iOS HIG mirror, so re-check against the live pages before locking.
