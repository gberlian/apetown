#!/usr/bin/env python3
"""Edit the captured browser footage into a captioned walkthrough."""
import argparse
import json
import math
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from textwrap import wrap
import wave


PRESENTATION = Path(__file__).resolve().parent
FONTS = Path("/System/Library/Fonts/Supplemental")
FFMPEG = os.environ.get("APETOWN_FFMPEG", "ffmpeg")
FPS = 24


def run(*args):
    subprocess.run([str(arg) for arg in args], check=True)


def ffmpeg(*args):
    run(FFMPEG, "-hide_banner", "-loglevel", "error", *args)


def overlay(scene, destination):
    lines = scene["label"], scene["title"]
    width = 1260 if len(scene["title"]) > 39 else 1015
    run("magick", "-size", "1920x1080", "xc:none", "-gravity", "NorthWest",
        "-fill", "#102218F4", "-draw", f"roundrectangle 145,927 {145 + width},1040 15,15",
        "-fill", "#D3EAAC", "-font", FONTS / "Arial Bold.ttf", "-pointsize", 22,
        "-annotate", "+177+947", lines[0],
        "-fill", "#FFFDF4", "-font", FONTS / "Georgia.ttf", "-pointsize", 43,
        "-annotate", "+174+979", lines[1], destination)


def timestamp(seconds):
    ms = round(seconds * 1000)
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def captions_for(narration, start, duration):
    lines = wrap(narration, width=54, break_long_words=False)
    total = len(narration.split())
    cursor = start
    for index in range(0, len(lines), 2):
        chunk = "\n".join(lines[index:index + 2])
        end = cursor + duration * len(chunk.split()) / total
        yield f"{timestamp(cursor)} --> {timestamp(end)}\n{chunk}\n"
        cursor = end


def quoted(path):
    return "'" + str(path).replace("'", "'\\''") + "'"


def frame_manifest(clip, root, manifest):
    frames = clip["frames"]
    paths = [root / clip["name"] / frame["filename"] for frame in frames]
    entries = []
    for index, (file, frame) in enumerate(zip(paths, frames)):
        next_at = frames[index + 1]["at"] if index + 1 < len(frames) else clip["duration"]
        entries += [f"file {quoted(file)}", f'duration {max(1, next_at - frame["at"]) / 1000:.3f}']
    entries += [f"file {quoted(paths[-1])}"]
    manifest.write_text("\n".join(entries) + "\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("capture", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    subtitles = output.with_suffix(".srt")
    if output.exists() or subtitles.exists():
        raise SystemExit(f"Choose a new output path: {output}")
    output.parent.mkdir(parents=True, exist_ok=True)

    metadata = json.loads((PRESENTATION / "scenes.json").read_text())
    capture = args.capture.resolve()
    clips = json.loads((capture / "capture.json").read_text())
    with TemporaryDirectory(prefix="apetown-video-") as folder:
        temp = Path(folder)
        segments = []
        captions = []
        cursor = 0
        for index, clip in enumerate(clips):
            scene = metadata[clip["name"]]
            frames = temp / "frames.txt"
            frame_manifest(clip, capture, frames)
            graphic = temp / "overlay.png"
            overlay(scene, graphic)
            aiff, wav = temp / "speech.aiff", temp / "speech.wav"
            aiff.unlink(missing_ok=True)
            wav.unlink(missing_ok=True)
            run("say", "-v", "Daniel", "-r", 181, "-o", aiff, scene["narration"])
            run("afconvert", "-f", "WAVE", "-d", "LEI16", aiff, wav)
            with wave.open(str(wav)) as recorded:
                speech = recorded.getnframes() / recorded.getframerate()
            footage = clip["duration"] / 1000 + scene.get("end_hold", 0)
            length = math.ceil(max(footage, speech + .45) * FPS) / FPS
            segment = temp / f"clip-{index}.mp4"
            ffmpeg("-f", "concat", "-safe", "0", "-i", frames, "-i", graphic, "-i", wav,
                   "-filter_complex", "[0:v]scale=-2:930,pad=1920:1080:(ow-iw)/2:0:color=0x101812,"
                   "fps=24,tpad=stop_mode=clone:stop_duration=10[base];[base][1:v]overlay=0:0[v]",
                   "-map", "[v]", "-map", "2:a", "-af", "adelay=200,apad", "-t", length,
                   "-c:v", "libx264", "-preset", "veryfast", "-crf", 17, "-pix_fmt", "yuv420p",
                   "-c:a", "aac", "-ar", 48000, "-ac", 1, segment)
            segments.append(f"file {segment.name}")
            captions.extend(captions_for(scene["narration"], cursor + .2, speech))
            cursor += length

        source = temp / "concat.txt"
        source.write_text("\n".join(segments) + "\n")
        ffmpeg("-f", "concat", "-i", source, "-c", "copy", "-movflags", "+faststart", output)
        subtitles.write_text("\n".join(f"{index}\n{caption}" for index, caption in enumerate(captions, 1)))


if __name__ == "__main__":
    main()
