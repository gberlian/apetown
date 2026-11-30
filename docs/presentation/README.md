# Apetown first-run walkthrough

[Download the narrated video](apetown-onboarding.mp4) · [English captions](apetown-onboarding.srt)

The video follows the Bellwether Repair Club in a real Chromium recording. It shows project creation, the owner submitting the questionnaire, the brief moving to Done with its proof link, a passing check, and the pending publishing decision. The website files are prepared in advance and loaded between takes. Provider connection inside Apetown, live agent chat, and automatic handoffs are still in development.

## Re-record on macOS

Use Node 22.13 or later, Chrome, Python 3, ImageMagick, FFmpeg with H.264 and AAC support, and the macOS Daniel voice. Run from the repository root.

```sh
capture=$(mktemp -d)
node docs/presentation/capture.mjs "$capture"
python3 docs/presentation/render.py "$capture" "$capture/apetown-onboarding.mp4"
```

The recorder creates a temporary local installation and records the actual browser interactions. Set `CHROME_PATH` or `APETOWN_FFMPEG` to use a specific executable. Edit [scenes.json](scenes.json) to change the narration, labels, or holds. The renderer exports an MP4 and a matching SRT file.
