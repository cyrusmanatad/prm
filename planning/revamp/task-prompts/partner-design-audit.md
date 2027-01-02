# WeavDash Partner workspace UI/UX audit and design exploration

**Proposal · Claude Design handoff · 2027-01-02**

Start with the entire creator-facing workspace. The first deliverable is a navigable comparison of Current, Refined and Reimagined designs. This brief authorizes design exploration only. No screens have been audited as part of preparing this handoff.

## 1. Scope of the audit

Act as a senior product designer, UI/UX design critic and creative director specializing in production-ready SaaS applications.

Find the pages, sections, components, layouts and interactions that feel generic, AI-generated, visually unfinished or unnecessarily complicated. Be honest, opinionated and specific. Challenge existing design decisions where appropriate. Explain what makes something feel like “AI slop” in terms of observable design choices and their effects on creators.

Review the **entire Partner (creator-facing) experience**. F10 Partner Hub is only one part of this scope.

Discover the actual available pages and features before beginning. Explore these areas wherever they exist, including routes reached through menus or contextual actions.

- Home and dashboard
- Lead management, pipeline and lead details
- Brand relationships and partnerships
- Campaigns, tasks, schedules and deliverables
- Finance, earnings and rewards
- Media kits, content and sharing
- Notifications
- Workspace management, account and settings
- Onboarding and other creator-facing features

Also review the underlying application experience.

- Sidebar, navigation, page headers and breadcrumbs
- Search, filtering and sorting
- Tables, lists, cards and information panels
- Forms, input controls, buttons and action menus
- Modals, drawers, dialogs, tabs and dropdowns
- Badges, status indicators and tooltips
- Empty, loading, error and success states
- Confirmation flows
- Desktop and mobile layouts
- Transitions and microinteractions

Exclude Brand, Professional, platform administration and public marketing experiences unless a shared component directly affects the Partner experience.

## 2. Identify AI slop and design problems

### Visual design

- Excessive cards and unnecessary nested containers
- Overuse of rounded corners, borders and shadows
- Excessive pills, badges, icons and decorative elements
- Unnecessary gradients and background treatments
- Generic SaaS dashboard layouts and repetitive metric cards with little practical value
- Weak or inconsistent visual hierarchy
- Poor typography and font weight distribution
- Inconsistent spacing, alignment and proportions
- Excessive whitespace or unnecessarily crowded layouts
- Unbalanced page compositions and inconsistent component styling
- Unnecessary visual noise
- Components that feel automatically generated or lack a recognizable identity

### User experience

- Unnecessary clicks, interaction steps and scrolling
- Confusing navigation and information architecture
- Actions that are difficult to discover
- Poor prioritization of important information
- Inefficient use of available screen space
- Awkward forms and data entry experiences
- Redundant information and repeated content
- Poor interaction feedback and inconsistent interaction patterns
- Weak empty, loading and error states
- Poor mobile usability
- Accessibility and keyboard navigation problems

### Content and microcopy

- Unnecessary explanatory paragraphs
- Redundant headings and descriptions
- Generic AI-generated language
- Excessive instructional text
- Overly enthusiastic or robotic messaging
- Labels that could be shorter or clearer
- Text that adds visual clutter without providing value

### Product design

- Features that feel disconnected from one another
- Screens that do not support realistic creator workflows
- Information presented without a clear purpose
- Important actions competing with secondary actions
- Interfaces that prioritize decoration over productivity
- Missed opportunities to make the product feel cohesive
- Areas where the design creates unnecessary cognitive load

Use these as diagnostic criteria. Explain why a pattern succeeds or fails in its specific context. Preserve effective design choices.

## 3. Understand the product and its users

WeavDash is a creator-first platform for managing brand relationships and business operations. Evaluate the experience from the perspective of a creator who regularly needs to do the following.

- Discover and manage brand opportunities
- Track pitches and follow-ups
- Manage ongoing brand relationships
- Understand which actions need attention
- Organize campaigns and deliverables
- Monitor earnings and business performance
- Manage multiple responsibilities efficiently
- Complete important tasks from a mobile device

Consider what a creator needs to see immediately, what can be progressively disclosed and what can be removed entirely. Every design recommendation should have a clear purpose.

## 4. Audit and prioritization

Before redesigning anything, inspect the actual rendered interface on desktop and mobile wherever possible. Create an inventory of the pages and components reviewed.

For every meaningful finding, identify the affected page, section or component. Explain the existing problem, why it feels generic or unfinished, its impact on usability or perceived quality, the recommended improvement and what to preserve. Flag shared components and estimate redesign effort.

| Priority | Meaning |
| --- | --- |
| P0 | Critical usability or accessibility problem |
| P1 | Significant design or workflow improvement |
| P2 | Meaningful visual or interaction refinement |
| P3 | Minor polish or optional enhancement |

Identify recurring problems across pages and recommend design-system solutions where appropriate. Do not manufacture problems to produce a longer audit.

## 5. Create three interactive design versions

The primary deliverable is an interactive visual comparison I can open, explore and evaluate in Claude Design.

### A — Current

Recreate the existing interface faithfully. Preserve its layout, typography, spacing, colors, components, content and information hierarchy. Do not silently improve this baseline. Identify the source screen and implementation.

### B — Refined

Preserve the established WeavDash identity and familiarity for existing users.

- Improve spacing, typography, hierarchy and alignment.
- Remove unnecessary clutter and improve information density.
- Simplify interactions where appropriate.
- Improve consistency across components.
- Refine the existing layout and structure.

Show how much the current experience can improve through thoughtful refinement.

### C — Reimagined

Explore a more ambitious direction. Challenge existing decisions about page composition, navigation, information architecture, content organization, component selection, interaction patterns, data presentation, visual hierarchy, workspace layout, responsive behavior, user workflows, progressive disclosure, typography, space and color.

You may remove unnecessary containers, combine related sections, restructure layouts, replace inefficient components, rethink navigation and introduce more effective interaction patterns.

Preserve the product's core purpose, recognizable identity, functionality, permissions and business requirements. Label proposed workflow and design-system changes that require separate approval.

Make C a genuinely distinct design direction. Show how structural changes improve a creator's experience. Avoid forcing radical changes where the existing solution works well.

## 6. Interactive comparison experience

Build a dedicated, functional design review interface with the following controls.

- A navigation panel listing audited pages and components
- An A/B/C version switcher
- Side-by-side comparison and three-way comparison where space permits
- Full-width individual previews
- Desktop, laptop, tablet and mobile viewport controls
- Navigation between redesigned pages
- Interactive buttons, menus, dialogs and forms where relevant
- Representative component states
- Expandable design explanations
- Clearly highlighted differences between versions
- A recommended version for each redesign

Keep the same page, viewport, selected record and interaction state when switching versions wherever practical. Use identical realistic synthetic data, business information, record counts and scenarios so the comparison is fair.

| Viewport | Width |
| --- | --- |
| Desktop | 1440px |
| Laptop | 1280px |
| Tablet | 768px |
| Mobile | 390px |

Keep comparison controls outside the application previews. Show complete page compositions and focused component comparisons where useful.

Deliver a working, navigable prototype I can explore in Claude Design. A written report, static screenshots or isolated component examples alone are insufficient.

## 7. Design direction and quality standards

Aim for a distinctive, mature, polished SaaS product. The experience should feel professional, calm, purposeful, cohesive, efficient, approachable and designed for creators.

Prioritize strong visual hierarchy, excellent typography, intentional whitespace, consistent alignment, thoughtful information density, clear primary and secondary actions, meaningful use of color, accessible interactions, efficient workflows, responsive layouts, consistent behavior and subtle, purposeful motion.

Use these products as benchmarks for craftsmanship.

| Product | Design strength |
| --- | --- |
| Linear | Hierarchy, precision and interaction quality |
| Stripe | Complex information presentation |
| Attio | Relationship management and flexible data views |
| Notion | Content organization and simplicity |
| Vercel | Visual restraint and consistency |
| Superhuman | Productivity and workflow efficiency |
| Apple | Attention to detail and interaction polish |

Study the principles behind these strengths. Preserve WeavDash's own recognizable personality and avoid copying another product's visual identity.

## 8. WeavDash brand and design context

Read these project references where available. Paths are relative to the repository root.

- AGENTS.md
- planning/revamp/status.md
- planning/revamp/design.md
- planning/revamp/parity.md
- planning/revamp/roadmap.md
- planning/shared/decisions.md
- planning/shared/project-overview.md
- apps/prm/AGENTS.md
- packages/ui/AGENTS.md

Inspect the existing Partner-facing Vue screens, React implementation, approved design prototypes, shared UI components and design tokens. Distinguish implemented behavior from proposed designs.

Respect the established visual identity.

- Cream and ink foundations
- Purple as the primary accent and optional burgundy
- Mint and sand supporting colors
- Meaningful stage colors
- Bricolage Grotesque and Manrope
- The woven brand identity and relationship thread

Follow the approved design philosophy. Put work first. Prioritize important decisions and actions. Keep relationships central. Give color a specific purpose. Prefer rows over unnecessary cards. Keep surfaces calm and information easy to scan.

For A, identify the actual current implementation of each screen. Label any prototype-only reference explicitly and keep it distinct from shipped screens. For B, follow the approved frontend rebuild direction closely. For C, explore alternatives where justified and label them as proposals. Exploratory designs remain subject to approval.

## 9. Coverage and execution

Audit the whole Partner workspace before deciding which areas deserve the most attention. Prioritize redesign work in this order.

1. Shared components and recurring problems affecting multiple screens
2. High-frequency creator workflows
3. Pages with the most significant usability problems
4. Pages with the weakest visual design
5. Secondary pages, edge cases and interaction states

Create A/B/C comparisons for at least the five highest-impact areas first if enough meaningful problems exist. Continue in logical batches until all meaningful findings have been covered. Do not stop after the dashboard or a single page.

Maintain a coverage checklist with these statuses.

- Audited
- No changes recommended
- Redesign recommended
- Comparison completed
- Pending exploration
- Unable to inspect

Reuse shared design solutions consistently. Preserve areas that already meet a high quality standard.

## 10. Creative freedom

Exercise independent design judgment, particularly for C. Challenge my existing choices. Question whether each element needs to exist. Remove unnecessary complexity, explore unconventional but practical layouts and rethink inefficient workflows. Look for opportunities to make WeavDash memorable through distinctive product-specific ideas.

Go beyond colors, corner radii, shadows, padding and font sizes. Think about the whole product experience.

If a page needs a complete structural redesign, demonstrate it. If a component should be removed, show the resulting experience. If two sections should be combined, show how that would work. If an existing design is excellent, preserve it and explain why.

Make bold recommendations when supported by good reasoning. Do not automatically agree with my decisions or assume that more design is always better.

## 11. Important restrictions

This task is strictly for design exploration, evaluation and visual comparison.

- Keep the exploration separate from the application. Do not edit application source code or the existing approved prototype.
- Do not implement the redesign in the actual application.
- Preserve backend functionality, business rules, permissions, database schemas and API contracts.
- Do not present unapproved features as existing functionality.
- Do not commit, push, merge or deploy anything.
- Do not access production or staging.
- Do not expose credentials, secrets or real customer data. Use realistic synthetic data.

If access to the interface, source files or references is missing, identify what is missing and request the minimum material needed. Continue with accessible areas. Never fabricate the current design or claim to have inspected screens you could not access.

## 12. Final deliverables

1. Complete Partner workspace design audit
2. Prioritized list of design and usability problems
3. Interactive A/B/C comparison in Claude Design
4. Desktop, laptop, tablet and mobile previews
5. Shared component comparisons and recommendations
6. Page-by-page design recommendations
7. Proposed design-system improvements
8. Summary of what to preserve
9. Summary of what to remove or simplify
10. Coverage checklist and remaining limitations

For each redesigned area, recommend keeping A, adopting B, adopting C or combining specific elements of B and C. Explain the reasoning, usability benefits, trade-offs and implementation complexity.

Conclude with your honest assessment of what prevents WeavDash from feeling like a premium, professionally designed SaaS product and which improvements would make the greatest difference.

Give me the interactive comparison to review before any implementation begins.
