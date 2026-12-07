// Tests never touch the live board: a board started by the owner sets APETOWN_HOME
// (its settings, root C:\Rays) and that would leak into every spawned CLI.
delete process.env.APETOWN_HOME;
delete process.env.APETOWN_FRAME_ANCESTORS;
