# club-page

**Ultimate Vision:** A neighborhood where people can keep everyday things in use.
**Ultimate Purpose:** Give neighbors the information they need to join a free repair session.
**Roles:** The club organizer approves public details. The agent builds and checks the page.
**Week of 2026-11-30:** Built and checked the preview. Carry over organizer review.

Plan legend: `*` marks a must (without it the result fails); each step ends with who does it (session, sub-agent, handoff, owner) and roughly how long.

## 1. Publish-ready club page
- **Result:** A one-page club site with the next session, venue and what to bring.
- **Purpose:** Help a first-time visitor decide when to come and what to bring.
- **Plan:**
  - [x] * Build the page with the time, venue and packing list (session, 30m)
    proof: index.html
  - [x] Verify the layout at desktop and phone sizes (session, 15m)
    proof: style.css
  - [~] Review the public details with the club organizer (owner, 10m)
    proof: index.html
    decision: page-review
- **Check:** Verify the session details, internal links and local assets.
  check: run node checks/visit.mjs timeout=15s
- **Now:** The local preview is ready. The visit link and phone layout were checked in Chrome.

<!-- domain-discovery-v1 -->
## 2. Inventory and assess existing sources
- **Result:** A reviewable discovery report for A fictional neighborhood repair café in Bellwether.
- **Purpose:** Resolve owner-selected discovery questions within approved constraints.
- **Plan:**
  - [ ] * Inventory owner-provided sources and record provenance — proof pending (UNVERIFIED): source inventory (owner, 30m)
  - [ ] Assess coverage, reliability and relevance against the selected scope — proof pending (UNVERIFIED): assessment table (owner, 30m)
  - [ ] List gaps and propose the next evidence collection step — proof pending (UNVERIFIED): gap list and recommendation (owner, 30m)
- **Check:** UNVERIFIED — owner reviews provenance, coverage and gaps.
  check: manual
- **Now:** Not started; no external work authorized. See domain discovery insights for scope and constraints.
