// @jsxImportSource jsx-ai
export { Confined, executeTool } from "./tool-execution.ts";
export function HarnessTools() {
  return (
    <>
      <tool name="plan_task" description="Plan a worker task linked to a GOALS.md card. Validation must exit zero only for correct output.">
        <param name="title" type="string" required>Task title</param>
        <param name="role" type="string" required>Configured worker role</param>
        <param name="card" type="string" required>Card text prefix</param>
        <param name="message" type="string" required>Complete worker instructions and context</param>
        <param name="files" type="string" required>JSON array of relative paths or repo/ref objects</param>
        <param name="validate" type="string" required>Full validate.ts script. It runs as `bun validate.ts OUTPUT` with the task folder as working directory; the worker's returned files are under path.join(process.argv[2], "files") at their relative paths, so read and test them there, never relative to the working directory</param>
      </tool>
      <tool name="apply_task" description="Apply a done task's passing output, run known project tests and record diff.">
        <param name="id" type="string" required>Task id</param>
      </tool>
      <tool name="read_file" description="Read a UTF-8 text file (project folder or its repos). Long files are cut; use offset/limit lines.">
        <param name="path" type="string" required>Absolute path, or relative to the project folder</param>
        <param name="offset" type="number">First line (1-based)</param>
        <param name="limit" type="number">Number of lines</param>
      </tool>
      <tool name="list_dir" description="List a folder's entries (dirs end with /).">
        <param name="path" type="string" required>Folder path</param>
      </tool>
      <tool name="write_file" description="Create or replace a whole file.">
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

