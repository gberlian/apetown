// @jsxImportSource jsx-ai
export { Confined, executeTool } from "./tool-execution.ts";
/** plan_task and apply_task appear only when a live worker can take a task (apply also while a done task waits). */
export function HarnessTools({ delegate = true, apply = true }: { delegate?: boolean; apply?: boolean } = {}) {
  return (
    <>
      {delegate && (
      <tool name="plan_task" description="Plan a worker task linked to a GOALS.md card. Validation must exit zero only for correct output.">
        <param name="title" type="string" required>Task title</param>
        <param name="role" type="string" required>Configured worker role</param>
        <param name="card" type="string" required>Card text prefix</param>
        <param name="message" type="string" required>Complete worker instructions and context</param>
        <param name="files" type="string" required>JSON array of relative paths or repo/ref objects</param>
        <param name="validate" type="string" required>Full validate.ts script. It runs as `bun validate.ts OUTPUT` with the task folder as working directory; the worker's returned files are under path.join(process.argv[2], "files") at their relative paths, so read and test them there, never relative to the working directory</param>
      </tool>
      )}
      {apply && (
      <tool name="apply_task" description="Apply a done task's passing output, run known project tests and record diff.">
        <param name="id" type="string" required>Task id</param>
      </tool>
      )}
      <tool name="card_add" description="Add a card to a result's Plan in GOALS.md (validated, line endings kept, RPM rules checked afterwards). Use this, never a hand edit, for cards.">
        <param name="result" type="number" required>Result number (the N in "## N. Title")</param>
        <param name="text" type="string" required>Card text, one line, without [ ] or * markers</param>
        <param name="must" type="boolean">True for a must (adds the * marker)</param>
        <param name="who" type="string">session, sub-agent, handoff or owner (default session)</param>
        <param name="duration" type="string" required>How long, e.g. 20m, 2h, 1d</param>
        <param name="mark" type="string">open (default) or running; running makes it the result's only [~] card</param>
        <param name="before" type="string">Insert before the card starting with this text (default: end of the Plan)</param>
      </tool>
      <tool name="card_mark" description="Mark a card open, running ([~], the only one in its result) or done ([x], needs proof, written as an indented proof: line).">
        <param name="result" type="number" required>Result number</param>
        <param name="card" type="string" required>The start of the card's text (unique within the result)</param>
        <param name="mark" type="string" required>open, running or done</param>
        <param name="proof" type="string">Proof: test output, file path, commit (required for done; also adds a proof line to other marks)</param>
      </tool>
      <tool name="card_list" description="List the cards of one result or all results, with their marks.">
        <param name="result" type="number">Result number (default: all)</param>
      </tool>
      <tool name="result_now" description={'Set a result\'s "- **Now:**" line: one plain sentence a stranger understands (no paths, hashes or tool names).'}>
        <param name="result" type="number" required>Result number</param>
        <param name="now" type="string" required>The new Now sentence</param>
      </tool>
      <tool name="ask_decision" description="Ask the owner a decision in the board's decision inbox (id and time stamped by the board). Either question with options, or questions for a questionnaire.">
        <param name="title" type="string" required>Short title</param>
        <param name="question" type="string">The question, with the context the owner needs</param>
        <param name="options" type="string">{'JSON array of options: [{"key":"yes","label":"Go ahead","detail":"optional longer text","images":["relative/path.png"]}]'}</param>
        <param name="questions" type="string">{'Instead of question/options, a questionnaire: JSON array [{"key":"q1","question":"...","options":[...]}, {"key":"q2","question":"...","text":true}]'}</param>
        <param name="allowNote" type="boolean">Let the owner add a note (default true)</param>
        <param name="card" type="string">Start of the GOALS.md card this decision blocks; the card gets a decision: line</param>
        <param name="deadline" type="string">UTC ISO time, e.g. 2026-12-03T12:00:00Z</param>
      </tool>
      <tool name="decision_answer_read" description="Read a decision and the owner's answer (or that it is still unanswered).">
        <param name="id" type="string" required>Decision id, e.g. d-20261201T101500-ab12cd34ef</param>
      </tool>
      <tool name="insight_write" description="Record an insight (how something actually behaves: a quirk, a limit, a cause found) as insights/YYYY-MM-DD-slug.md. Never overwrites; insights are permanent.">
        <param name="title" type="string" required>One line that states the behaviour</param>
        <param name="text" type="string" required>One plain paragraph: what happens, when, how we know</param>
      </tool>
      <tool name="status_write" description={'Rewrite the Status document (.board/status.md), your memory between turns. The board keeps its "## Last exchange" section.'}>
        <param name="body" type="string" required>Under 40 lines: "## Now", "## Open with the owner", "## Next"</param>
      </tool>
      <tool name="note_to_project" description="Send a note to another project on the board: written into its plans/ and delivered to its session or harness.">
        <param name="to" type="string" required>The other project's name</param>
        <param name="slug" type="string" required>Short name for the note, letters, digits and -</param>
        <param name="text" type="string" required>The note in Markdown, first line its title</param>
      </tool>
      <tool name="web_fetch" description="GET a web page or API and return readable text (HTML turned into text). 20 s timeout; long pages are cut, continue with offset. There is no web search tool.">
        <param name="url" type="string" required>http(s) URL</param>
        <param name="offset" type="number">Character offset to continue a cut page</param>
        <param name="max_chars" type="number">At most this many characters (default 20000)</param>
      </tool>
      <tool name="view_image" description="Look at a PNG or JPEG file in the project (e.g. a screenshot you made); the image is shown to you.">
        <param name="path" type="string" required>Image path</param>
      </tool>
      <tool name="screenshot" description="Open a page in headless Chrome at a width, save a PNG under .board/scratch/shots and show it to you.">
        <param name="url" type="string" required>http(s) URL, or an HTML file inside the project</param>
        <param name="width" type="number">Viewport width in px (default 1280; 390 for a phone)</param>
        <param name="height" type="number">Viewport height (default 900)</param>
        <param name="full_page" type="boolean">Capture a 4000 px tall window instead of the height</param>
        <param name="wait_ms" type="number">Extra wait after load (default 300)</param>
      </tool>
      <tool name="run_background" description="Start a long command (build, test suite, render) in the background; output goes to a log in scratch. Returns a job id at once.">
        <param name="command" type="string" required>The command line (bash)</param>
        <param name="cwd" type="string">Working folder (default: the project folder)</param>
      </tool>
      <tool name="job_status" description="A background job's state (running or exit code) and the tail of its log; without id, the recent jobs.">
        <param name="id" type="string">Job id from run_background</param>
        <param name="lines" type="number">Log lines to show (default 40)</param>
      </tool>
      <tool name="read_file" description="Read a UTF-8 text file (project folder or its repos). Long files are cut; use offset/limit lines.">
        <param name="path" type="string" required>Absolute path, or relative to the project folder</param>
        <param name="offset" type="number">First line (1-based)</param>
        <param name="limit" type="number">Number of lines</param>
      </tool>
      <tool name="list_dir" description="List a folder's entries (dirs end with /).">
        <param name="path" type="string" required>Folder path</param>
      </tool>
      <tool name="write_file" description="Create or replace a whole file. Scratch work (drafts, downloads, test output) goes to .board/scratch, which is git-ignored. Not for decisions, insights or the status document: they have their own tools.">
        <param name="path" type="string" required>File path</param>
        <param name="content" type="string" required>Full new content</param>
      </tool>
      <tool name="edit_file" description="Replace one exact, unique piece of text in a file.">
        <param name="path" type="string" required>File path</param>
        <param name="old" type="string" required>Exact text that occurs once</param>
        <param name="new" type="string" required>Replacement</param>
      </tool>
      <tool name="run" description="Run a shell command (bash) in the project folder or one of its repos, e.g. a goal's check, tests, git status/add/commit, grep. Timeout 120 s; returns exit code and the output tail.">
        <param name="command" type="string" required>The command line</param>
        <param name="cwd" type="string">Working folder (default: the project folder)</param>
      </tool>
    </>
  );
}

