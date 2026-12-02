# 0005. Cognitive Neighborhood KNN & Percentile Ranking Architecture

Status: accepted

## Context

Issue #21 introduces individualized peer comparison on assessment reports and the personal dashboard: metric-level percentile rankings across `accuracy`, `d'`, `M_ratio`, and `calibration_bias`, plus a 15-peer K-Nearest Neighbors (KNN) micro-cluster in the 4D cognitive manifold highlighted by the 3D Dome and Cosmic Galaxy Compass. Without explicit boundaries, percentile dimensions and KNN coordinates could diverge from existing manifold visualizations, repeat sessions by the same subject could crowd out distinct peers, and private sessions could leak through neighbor queries.

## Decisions

1. **Dual-Role Metric Spaces (4D Manifold KNN vs. Psychometric Percentiles)**:
   - **KNN Space**: Nearest-neighbor Euclidean distance reuses the canonical 4D `cognitive_manifold_vector` (`[d_star, m_ratio, calibration_bias, ive]`) and fixed theoretical-range normalization (`[1.0, 2.0, 2.0, 1.0]`) already shared by scatter views and Twin Duels, keeping spatial distances consistent across all visualizers.
   - **Percentile Dimensions**: Individual rank badges evaluate `first_order_accuracy`, `d_prime`, `m_ratio`, and `|calibration_bias|` (ranked ascending on absolute bias so `0` bias achieves the highest percentile). Both `percentile` ("beats X%") and `top_percent` (`100 - percentile`) are derived via mid-rank `((worse + 0.5 * equal) / total) * 100`.

2. **Population Deduplication, Scope, and Privacy Isolation**:
   - **Visibility Gate**: `private` sessions never enter another subject's candidate pool; `anonymous` peers remain masked behind codenames, and `public` peers retain profile metadata.
   - **Distinct-Peer Deduplication**: Authenticated users contribute at most their latest visible session to the comparison pool, and all sessions owned by the target subject's `user_id` are excluded from KNN candidates so prolific test-takers do not fill their own 15-peer neighborhood. Unauthenticated (`user_id IS NULL`) sessions act as individual candidates excluding only the target `session_id`.
   - **Sparse / Scoped Pools**: Supports `scope=global|friends` without padding sparse pools with out-of-scope strangers; fewer than 15 neighbors are returned verbatim.

3. **Decoupled Read API & Standalone Leaderboard Page**:
   - Served via a dedicated read endpoint (`GET /api/sessions/:id/neighborhood?k=15&scope=global|friends`) loaded on demand by the standalone `/leaderboard` page, avoiding embedding ranking tables or extra network calls inside every individual assessment report.
   - `/leaderboard` renders lightweight static Astryx percentile badge cards, the 15-peer neighbor list (with similarity and 4D Euclidean distance), and the multi-dimensional TOPSIS / sub-dimension leaderboards without embedding heavy 3D animated Cosmic Compass / Dome SVG stages. Individual assessment reports only offer a navigation action linking to `/leaderboard?session_id=<id>`.

## Consequences

- `computeCognitiveSimilarity` and backend KNN share one canonical 4D distance formula, preventing discrepancies between Twin Duel similarity and neighborhood badges.
- Percentile calculations remain invariant under ties and small sample sizes, though single-session pools (`total <= 1`) must be surfaced in UI as insufficient sample size rather than an unqualified `Top 0%`.
