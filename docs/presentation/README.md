# Apetown first-run walkthrough

[Download the narrated MP4](apetown-onboarding.mp4) · [English captions](apetown-onboarding.srt)

The presentation combines actual browser captures of the Bellwether Repair Club workflow with two labeled concept scenes. The recorded board shows the owner decision, the first card completing with proof, a passing visit check, and the organizer review. The site shown in the walkthrough was built in a separate Codex session. The concept scenes show in-window provider sign-in, live agent chat, and an automatic wake-and-handoff turn.

## Regenerate the video

From the repository root on macOS, with Python 3, ImageMagick, FFmpeg with H.264 and AAC support, and the macOS Daniel voice:

```sh
python3 docs/presentation/render.py /tmp/apetown-walkthrough.mp4
```

The renderer creates the MP4 and a matching SRT file. Edit [scenes.json](scenes.json) to change the narration, slide titles, or screenshots. To use a specific FFmpeg build, set `APETOWN_FFMPEG` to its executable path.
