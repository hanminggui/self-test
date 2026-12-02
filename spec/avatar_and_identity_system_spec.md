# Cognitive Identity, Multi-Layer SVG Art Assembly Engine & Medal Showcase Specification

## Problem Statement

Currently, assessment completion in the platform only outputs tabular psychometric numbers, standard radar charts, and static quadrant text labels. This introduces several critical limitations:

1. **Lack of Distinctive Visual Identity**: Every assessment completion produces the same generic archetype card with static icons. Subjects completing intensive Type-1 and Type-2 evaluations cannot visually see the reflection of their unique cognitive metrics ($d'$, $M\text{-ratio}$, $Bias$, $Accuracy$) in a tangible, generative art piece.
2. **Dual-Theme Aesthetic Disconnection**: The application features two carefully crafted design paradigms—**Playful Dopamine** (light mode: warm cream `#FFFDF8`, solid `#1C1917` stroke, drop shadows, candy accents) and **Acid Cyber Editorial** (dark mode: obsidian `#08080C`, fluorescent `#CCFF00`, high-contrast neon glowing filters). Existing asset placeholders do not adapt to these two radically divergent visual languages.
3. **Identity & Avatar Friction**: Users need to feel true ownership of their test results. Forcing an automatic overwrite of a user's personal/OAuth avatar creates frustration, whereas treating avatars as disposable or requiring manual multi-step "extraction" creates unnecessary interaction friction.
4. **Lack of Social Differentiation & Social Proof**: In social leaderboards, twin duels, and profile pages, there is no visual prestige attached to using in-house generated cognitive assets. Users have no way to curate and publicly exhibit multiple achievements (medals) gathered across repeated tests.

---

## Solution

Implement an **end-to-end Cognitive Identity, Multi-Layer SVG Art Assembly Engine, and Medal Showcase System**:

1. **Cognitive Identity Trinity (One Test = One Identity)**:
   - Each completed assessment produces an immutable **Cognitive Identity** containing three synchronized assets:
     - **1:1 Avatar**: A high-precision circular/rounded SVG avatar framed around the archetype's core gaze and crest.
     - **Identity Medal**: An ornate glyph medal representing the test achievement, suitable for showcase walls.
     - **Full Portrait / Dynamic Banner**: An ultra-high-definition character illustration that reflects both the base archetype and the 4-dimensional score tiers.
2. **Dynamic 96+ Combination Multi-Layer SVG Assembly Engine**:
   - Composes 8 canonical Base Archetypes (`Q1-CAL` through `Q8-DRI`) with 4 distinct metric dimensions ($d'$, $M\text{-ratio}$, $Bias$, $Accuracy$), each mapped to 3 hierarchical tiers (L1 Foundation, L2 Advanced, L3 Apex), producing 648 possible permutations.
   - Operates 100% in client-side vector SVG with zero external bitmap dependencies.
3. **Dual-Theme Native CSS Variable & Filter Morphing**:
   - Embedded SVG CSS variables dynamically switch between **Playful Dopamine** (solid `#1C1917` ink contours, warm fills, paper drop shadows) and **Acid Cyber** (fluorescent `#CCFF00`/`#FF3366` glows, obsidian negative space, vector holographic lattices) seamlessly without re-fetching or canvas redraws.
4. **Voluntary Equipping & The Profile Banner Privilege**:
   - The platform never forces an avatar override. Users can retain their original third-party OAuth avatar or choose any unlocked cognitive avatar.
   - **Prestige Privilege**: Equipping an in-house cognitive avatar unlocks an exclusive dynamic full-portrait illustration banner with animated particle flares on the user's personal profile (`/me`). Using a generic external avatar displays only a standard neutral banner.
5. **Medal Showcase Wall**:
   - Users who take multiple assessments accumulate multiple medals.
   - Users can curate which medals are pinned to their public profile showcase, allowing visitors to inspect the underlying quadrant and psychometric performance of each medal.
6. **Local Asset Export**:
   - Instant 1-click export of 1:1 avatars and medals to high-resolution PNG or pure SVG for use on external social networks (GitHub, WeChat, Discord).

---

## User Stories

### Assessment Completion & Identity Unlocking
1. As a test-taker completing an assessment, I want to see a unique multi-layer vector illustration dynamically assembled on my report page based on my exact archetype and metric tiers, so that my score feels personalized and visually striking.
2. As a test-taker, I want each completed test to award me a distinct Cognitive Identity containing an avatar, an Identity Medal, and a full portrait, so that I accumulate tangible digital assets from each session.
3. As a guest user completing a test, I want to preview my assembled avatar and identity immediately on the report page (read-only showcase & export), so that I am motivated to sign in and claim it.
4. As a guest user claiming my session, I want my newly unlocked Cognitive Identity to automatically become available in my personal asset codex upon first authentication.
5. As a test-taker, I want the system NOT to force-overwrite my existing OAuth avatar automatically, so that I maintain total control over my public profile appearance.

### Dual-Theme Visual Adaptation
6. As a user browsing in Light Mode, I want my avatar and portrait to display thick `#1C1917` ink lines, warm cream backgrounds, candy accents, and solid paper drop shadows, so that it matches the Playful Dopamine aesthetic.
7. As a user browsing in Dark Mode, I want my avatar and portrait to automatically transform with fluorescent `#CCFF00`/`#FF3366` outlines, holographic glow filters, and dark obsidian backdrops, so that it matches the Acid Cyber aesthetic.
8. As a user toggling between light and dark modes, I want the illustration and avatar to adapt instantly without reloading images or flickering.

### Profile Showcase & Prestige Incentive
9. As an authenticated user on my profile page (`/history` / `/me`), I want a single consolidated Identity Switcher panel (with visually identical identities sharing `quadrant_code` and 4D trait tiers merged with an `×N` badge), so that I can cleanly switch between my third-party OAuth avatar and any distinct earned Cognitive Identity without scattered controls or overwriting `users.avatar_url`.
10. As an authenticated user who equips a Cognitive Identity avatar, I want my navigation avatar and profile page banner to automatically activate the matching dynamic full-portrait illustration with animated energy particles, so that I feel rewarded for using my cognitive asset.
11. As an authenticated user using a standard third-party avatar (`equipped_identity_id === null`), I want my profile banner to show a clean default onboarding card explaining that equipping a Cognitive Identity unlocks a custom dynamic banner.
12. *(Phase 2)* As an authenticated user with multiple completed tests, I want a Medal Showcase section where all my unlocked Identity Medals are listed with their archetype titles and unlock timestamps.
13. *(Phase 2)* As an authenticated user, I want to check or uncheck specific Identity Medals to display on my public profile, so that I can curate the achievements visitors see.
14. *(Phase 2)* As a visiting user or friend viewing a subject's profile, I want to hover over or tap displayed Identity Medals to see a mini-card summarizing the quadrant code and core metrics ($d'$, $M\text{-ratio}$), so that I understand their achievement.

### Asset Export & Social Sharing
15. As a proud user, I want a "Save Avatar" button on the report page that downloads a crisp 1:1 PNG or standalone SVG file (with active theme tokens baked in), so that I can use it as my avatar on external platforms like WeChat, GitHub, or LinuxDo.
16. *(Phase 2)* As a user sharing my report, I want the share poster dialog to embed my personalized assembled avatar instead of a static placeholder, so that my shared poster looks authentic and impressive.
17. As an avid collector, I want the `/assets` codex to be a read-only visual showcase displaying my highest-tier assembled portrait for each of the 8 canonical archetypes, clearly distinguishing unlocked Cyber-Totem Busts from locked dashed silhouettes (while equipping lives solely in Profile `/history`).

### Boundary Conditions & Reliability
18. As a developer, I want the assembly engine to safely fall back to baseline L1 features if an assessment metric is missing, zero, or out of normal statistical bounds, so that rendering never throws errors.
19. As a mobile user on a 375px screen, I want the report page hero illustration to scale smoothly without overlapping text or breaking WCAG AA text contrast ratios.
20. As a performance-conscious user, I want the avatar SVG to render purely with vector math without blocking the main browser thread or downloading heavy external font/image files.

---

## Implementation Decisions

### 1. Domain Entities & Storage Extensions (Aligned with ADR 0001 & ADR 0005)
- **No Embedded i18n Strings in Storage**: Consistent with ADR 0001, all persistent records store only canonical keys (`quadrant_code`), numerical metric scores, tier integers (`1 | 2 | 3`), and ISO timestamps. All textual titles, praises, and UI copy are resolved dynamically via active i18n locale (`en` / `zh`).
- **Derived `CognitiveIdentityRecord` (No Redundant Duplication in `users.metadata_json`)**:
  ```typescript
  interface CognitiveIdentityRecord {
    session_id: string;
    quadrant_code: string; // "Q1-CAL" .. "Q8-DRI"
    traits: {
      acuity_tier: 1 | 2 | 3;      // derived from d'
      metacog_tier: 1 | 2 | 3;     // derived from m_ratio
      calibration_tier: 1 | 2 | 3; // derived from calibration_bias
      accuracy_tier: 1 | 2 | 3;    // derived from first_order_accuracy
    };
    unlocked_at: string;
  }
  ```
  Derived dynamically from `completed_sessions` owned by the user (`user_id = user.id`).
- **Equipping & Showcase State in `UserMetadata` (`users.metadata_json`)**:
  - `UserMetadata.equipped_identity_id: string | null` (references a `session_id` owned by the user; `null` uses external OAuth avatar; `users.avatar_url` is never overwritten).
  - *(Phase 2)* `UserMetadata.showcased_medal_ids: string[]` (array of `session_id`s chosen for public display).

### 2. Multi-Layer SVG Assembly Architecture
- **Layer Stacking Hierarchy (Back to Front)**:
  1. `Layer 0: Background Energy Aura / Grid Lattice` (driven by `accuracy_tier` & theme).
  2. `Layer 1: Orbiting Metacognitive Runes / Astrolabe Rings` (driven by `metacog_tier`).
  3. `Layer 2: Cyber-Totem Bust / Base Archetype Form` (driven by `quadrant_code`, 8 distinct pure-vector silhouettes; locked state renders a dashed silhouette when `locked={true}`).
  4. `Layer 3: Calibration Pectoral Crest / Core Seal` (driven by `calibration_tier`).
  5. `Layer 4: High-Dimensional Vision Sight / Headgear` (driven by `acuity_tier`).
  6. `Layer 5: Foreground Particle & Theme Filter Layer` (CSS glowing filters & specular highlights).
- **Instance-Safe SVG IDs**: Every `<clipPath>` and `<filter>` ID in `<defs>` must be scoped per component instance (e.g., via React `useId()`) so multiple concurrent renders on one page (such as banner + avatar on `/me`) never collide.
- **ViewBox Adaptability**:
  - `variant="portrait"`: Full composition canvas `viewBox="0 0 800 1000"`.
  - `variant="banner"`: Wide landscape canvas `viewBox="0 100 1200 450"` with focal alignment.
  - `variant="avatar"`: Focused crop `viewBox="180 140 440 440"`.
  - `variant="medal"`: Ornamental framed badge canvas `viewBox="0 0 600 600"`.

### 3. Dual-Theme CSS Morphing & Standalone Export
- Injected within `<svg><defs><style>...</style></defs></svg>`:
  - Uses CSS classes `.theme-light` and `.theme-dark`, responding to `:host-context(html.dark)` or ancestor selector `html.dark .composite-avatar-engine`.
  - Light mode: solid ink strokes (`#1C1917`), drop shadows `feDropShadow dx="0" dy="6" floodColor="#1C1917"`.
  - Dark mode: fluorescent strokes (`#CCFF00`, `#FF3366`, `#38BDF8`), neon glow filters.
- **Standalone Export Fidelity**: When exporting SVG or rasterizing to PNG, the exporter detects the active theme (`theme="auto"` resolves against `document.documentElement.classList.contains("dark")`) and bakes resolved CSS color tokens inline onto the cloned SVG root so downloaded `.svg`/`.png` files match the active light/dark theme without external stylesheet ancestors.

### 4. API Contracts
- `POST /api/me/identity/equip`:
  - Request: `{ session_id: string | null }`
  - Validates ownership (`completed_sessions.user_id === user.id`) when `session_id` is non-null; returns `403`/`404` otherwise.
  - Response: `{ success: true, equipped_identity_id: string | null, equipped_identity: CognitiveIdentityRecord | null }` (and refreshes auth cookie if needed).
- `GET /api/auth/me` & `GET /api/me/profile`:
  - Includes resolved `equipped_identity: CognitiveIdentityRecord | null` alongside `user` so global navigation (`UserNav`, `AppLayout`, `MobileNavDrawer`) can render equipped cognitive avatars across all routes without extra requests.
- `GET /api/me/assets`:
  - Returns existing quadrant-level `assets` codex plus derived `identities: CognitiveIdentityRecord[]`, `equipped_identity_id`, and *(Phase 2)* `showcased_medal_ids`.
- *(Phase 2)* `POST /api/me/medals/showcase`:
  - Request: `{ session_ids: string[] }`
  - Response: `{ success: true, showcased_medal_ids: string[] }`

---

## Testing Decisions

### What Makes a Good Test
- Tests must assert **observable behavior and contracts**, never internal variable names or private helper functions.
- SVG tests should verify valid XML markup, required semantic layer groups, unique per-instance `<defs>` IDs, distinct archetype silhouettes across `Q1-CAL`–`Q8-DRI`, and correct theme classes/export output, rather than exact cubic Bézier curve point coordinates.
- API tests must verify authorization boundaries (cannot equip another user's `session_id`), idempotency, data persistence, and non-destruction of `users.avatar_url` and assessment history.

### Testing Seams

#### Seam 1: HTTP API & Asset State Seam (Highest Backend Seam)
- **Target**: `app.request` targeting Hono server endpoints.
- **Coverage**:
  - Claiming or completing a session derives a `CognitiveIdentityRecord` in `GET /api/me/assets`.
  - Pre-existing OAuth `users.avatar_url` is preserved (never overwritten).
  - Calling `POST /api/me/identity/equip` validates ownership, sets and clears `equipped_identity_id`, and updates `GET /api/auth/me` / `GET /api/me/assets`.
  - *(Phase 2)* Calling `POST /api/me/medals/showcase` validates ownership of session IDs and updates the showcase list.
- **Prior Art**: [`tests/guest_claim_and_assets.test.ts`](file:///Users/aduang/orca/workspaces/self-test/feat-avatar-96-svg/tests/guest_claim_and_assets.test.ts), [`tests/api.test.ts`](file:///Users/aduang/orca/workspaces/self-test/feat-avatar-96-svg/tests/api.test.ts).

#### Seam 2: Assembly Engine Component & Export Seam (Highest Frontend Seam)
- **Target**: `CompositeArchetypeAvatar` rendering, `parseAvatarTraits` helper, and `avatarExport` serialization.
- **Coverage**:
  - Renders valid pure-vector SVG (zero `<image>`/`q1_sovereign.jpg` dependencies) for all 8 archetypes (`Q1-CAL`–`Q8-DRI`) across permutation tiers (L1, L2, L3) and locked silhouettes without throwing.
  - Emits unique `<clipPath>` / `<filter>` IDs across multiple mounted instances.
  - Correctly applies `variant` viewports (`avatar`, `medal`, `portrait`, `banner`).
  - Safely falls back to valid defaults when receiving missing or extreme psychometric values ($d' < 0$, $\text{NaN}$, extreme bias).
  - SVG export serialization bakes active theme colors cleanly without external stylesheet or network dependencies.
- **Prior Art**: [`tests/share_poster_component.test.ts`](file:///Users/aduang/orca/workspaces/self-test/feat-avatar-96-svg/tests/share_poster_component.test.ts), [`tests/share_poster_generator.test.ts`](file:///Users/aduang/orca/workspaces/self-test/feat-avatar-96-svg/tests/share_poster_generator.test.ts).

---

## Out of Scope

1. **User Freehand Customization / Color Picker**: The system strictly computes visual features deterministically from scientific assessment metrics; manual color wheels or freeform cosmetic avatar editors are out of scope.
2. **Blockchain / Web3 NFT Minting**: "Minting" and "assets" refer strictly to in-app digital trophies and avatar codices within the platform's database. No cryptographic smart contracts or external token networks are involved.
3. **External Avatar Upload Hosting**: The platform maintains OAuth-provided avatars or internal vector SVG avatars; arbitrary image file upload storage (e.g. S3 user photo uploads) is out of scope.

---

## Further Notes

- **Zero Bundle Bloat**: All 8 archetypes and trait layers are modeled as optimized SVG paths and procedural geometries, ensuring the total bundle size increase is under 40KB gzipped.
- **Accessibility & Contrast**: As mandated by `TASK_BRIEF.md`, all text overlaying full-portrait cards and banners will maintain WCAG AA contrast via dark/light backdrop masks.
