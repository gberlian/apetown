# Apetown concepts and proposed workflow

This is a working specification for discussing what Apetown should mean and how a project should progress. The terminology below captures the product concepts and notes where the current implementation differs. The first-run and automatic agent workflow describe a direction to agree on before treating it as implemented behavior.

## Why Apetown exists

An owner has something they want to accomplish. An agent can investigate, make things, run tools, and ask questions. Apetown keeps the intended outcome, the work, and the evidence in a project the owner can follow over time.

The owner should be able to answer four questions at any point.

1. What are we trying to achieve, and why?
2. What is happening now, and what needs my input?
3. What has been completed, and what evidence supports it?
4. What happens next?

## The people and the workspace

The **owner** defines the direction and makes the decisions that require their judgment. The owner can refine the desired outcome as they learn more.

An **agent** is a configured AI assistant that works on the project. An agent can read project context, propose work, use its available tools, and report what it did. A **session** is a particular run of an agent. A project can continue across sessions.

The **board** is the local interface for viewing and interacting with the project. The current board reads project files and shows results, plan cards, checks, decisions, and supporting documents. Its Chat tab reads compatible local Claude Code transcripts. The portable board's Save note action writes a project note.

A **ray** is a direction of attention within a project, with an outcome and a board of tasks. A project can have rays for different directions of work. For a repair club, a website ray, a volunteer ray, and a repair-session ray could contribute to the same project.

The current portable implementation stores each named project as a folder under `~/rays` and displays results and their task boards within it. The project-and-ray relationship needs to be represented clearly in the product as it evolves.

## Direction and outcomes

The **vision** describes the future the project is working toward. The project's **purpose** describes why it exists. **Roles** record who is responsible for the work and decisions.

A **result** is a specific outcome the project wants to achieve. A result also has a **purpose** explaining why that outcome matters. A useful result makes it possible to decide when the work has reached its goal.

For the repair club, the vision is a neighborhood that keeps everyday items in use. The first result is a page where visitors can find the next session, venue, and what to bring. Its purpose is to help a first-time visitor plan a visit.

## Plan, work, and evidence

A **plan** describes the work toward a result. Each **card** is one piece of work on that plan. The current board presents cards as planned, running, or done. A **must** is a card marked as necessary for the result.

**Proof** is evidence attached to work. It can point to a file, an image, a report, or a commit. Proof should help someone inspect what happened. A card marked done needs evidence appropriate to its claim.

A **check** evaluates a defined condition. The current implementation supports commands, HTTP status checks, file-age checks, and manual review. A check has a recorded verdict and output. Its verdict covers the condition it actually tests. A page-content check can establish that a venue appears on a page. The organizer may still need to confirm that the venue is correct.

**Now** records the current state in plain words. A **resume note** gives the next session the current state, work in flight, next action, decisions waiting on the owner, and relevant gotchas.

## Decisions and learning

A **decision** is a question that needs a response. It has context, options or questions, and a saved answer. A decision can be linked to a card, so the owner can see what is waiting on them. An answer records the choice and any note the owner provides.

An **insight** is project context worth retaining for future work. It might be an owner preference, a constraint, a finding, or a lesson from a check. An insight should state what is known and, when relevant, where it came from.

A **gotcha** records a problem that a future session should know how to recognize or avoid. A **weekly review** records what was completed, crossed off, and carried forward.

## Handoffs

A **handoff** is a bounded assignment to another agent. It includes the intended result, relevant material, constraints, expected output, and how the receiver's work will be checked.

The receiving agent returns work and evidence. A reviewer inspects the return and runs the acceptance checks before applying it. The current portable workflow supports file-based handoff briefs and review. Automatic dispatch and application need an additional execution mechanism.

A **handover** transfers responsibility for an ongoing session to a successor. The successor needs enough context to understand the current result, completed work, open decisions, and next action.

## Proposed first-run experience

The intended experience discussed so far is a continuous path from installation to meaningful work.

1. The owner opens Apetown and connects a Codex or Claude account through the provider's supported sign-in flow.
2. The owner creates a ray and sees an initial card, a live agent conversation, and a decision requesting the information needed to begin.
3. The owner answers the decision. Apetown saves the answers, completes the initial card, and attaches the saved answer as proof.
4. A harness notices the answer and starts or resumes the appropriate agent turn. The agent reads the answers and develops concrete results and plan cards.
5. The agent works on those cards, asks further decisions when judgment is needed, and records evidence and check results.
6. The agent can delegate a bounded card through a handoff. The returned work is reviewed and checked, and the board shows its state and proof.
7. The owner can follow progress in the board and chat, inspect evidence, and see what needs a decision.

The current board supports project questionnaires, decisions, insights, cards, and checks. The source branch also adds a linked initial brief card that completes when answers are applied. Agent selection and provider sign-in inside the window, live Codex and Claude conversation, and an automatic wake-and-handoff loop still need design and implementation.

## Questions to agree on

- **Project and ray.** How should the interface create, name, and navigate the different rays within a project?
- **Direction.** Which information must the owner provide before work begins, and which questions should the agent ask as the project develops?
- **Results.** Can multiple results run at once? Who approves a new result and when is a result considered complete?
- **Cards.** Which states should be visible when a card is blocked or waiting for a handoff? What evidence is required before a card moves to done?
- **Decisions.** Should all answers automatically wake an agent? How should an owner correct an earlier answer while preserving the history?
- **Agents.** Should the owner choose one provider for the whole project or choose an agent for each task? What should appear in chat when no agent is active?
- **Handoffs.** Who can start a handoff, and must the owner approve the returned work before it is applied?
- **Checks.** Which actions may the harness run automatically, and how does the owner see a check's scope, output, and failure?
- **First run.** What should happen when a provider CLI is missing, a sign-in expires, or the owner wants to explore before connecting an account?

These are discussion points for the product specification. The answers may change the concepts and the implementation.
