#!/usr/bin/env python3
"""Render the narrated presentation on macOS using ImageMagick and FFmpeg."""
import json
import math
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from textwrap import wrap
import wave


PRESENTATION = Path(__file__).resolve().parent
IMAGES = PRESENTATION.parent / "img"
FONTS = Path("/System/Library/Fonts/Supplemental")
ARIAL = FONTS / "Arial.ttf"
BOLD = FONTS / "Arial Bold.ttf"
GEORGIA = FONTS / "Georgia.ttf"
FFMPEG = os.environ.get("APETOWN_FFMPEG", "ffmpeg")
FPS = 24


def run(*args):
    subprocess.run([str(arg) for arg in args], check=True)


def text(font, size, color, position, value):
    return ["-font", font, "-pointsize", size, "-fill", color, "-annotate", position, value]


def render_frame(scene, index, count, frame):
    command = ["magick", "-size", "1920x1080", "xc:#101812", "-gravity", "NorthWest"]
    command += text(BOLD, 23, "#CFE798", "+68+37", scene["label"])
    command += text(GEORGIA, 63, "#FAF9F2", "+66+75", scene["title"])
    command += text(ARIAL, 27, "#C4CFC1", "+70+161", scene["detail"])

    if image := scene.get("image"):
        command += ["(", IMAGES / image, "-resize", "1710x758", ")", "-gravity", "Center", "-geometry", "+0+54", "-composite", "-gravity", "NorthWest"]
    else:
        command += ["-fill", "#17251A", "-stroke", "#3B5340", "-strokewidth", "2", "-draw", "roundrectangle 70,255 1850,940 24,24", "+stroke"]
        for line, value in enumerate(scene["lines"]):
            command += text(BOLD if line == 0 else ARIAL, 38, "#F0F3E7", f"+127+{321 + line * 117}", value)

    command += ["-fill", "#354737", "-draw", "rectangle 70,998 1850,1000"]
    command += ["-fill", "#CFE798", "-draw", f"rectangle 70,998 {70 + round(1780 * index / count)},1000"]
    command += text(BOLD, 18, "#C4CFC1", "+70+1023", "BELLWETHER REPAIR CLUB  /  APETOWN")
    command += text(ARIAL, 18, "#C4CFC1", "+1778+1023", f"{index:02d} / {count:02d}")
    run(*command, frame)


def timestamp(seconds):
    ms = round(seconds * 1000)
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def append_captions(captions, narration, start, duration):
    lines = wrap(narration, width=54, break_long_words=False)
    total_words = len(narration.split())
    cursor = start
    for index in range(0, len(lines), 2):
        chunk = "\n".join(lines[index:index + 2])
        end = cursor + duration * len(chunk.split()) / total_words
        captions.append(f"{len(captions) + 1}\n{timestamp(cursor)} --> {timestamp(end)}\n{chunk}\n")
        cursor = end


def main():
    output = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else PRESENTATION / "apetown-onboarding.mp4"
    output.parent.mkdir(parents=True, exist_ok=True)
    subtitles = output.with_suffix(".srt")
    if output.exists() or subtitles.exists():
        raise SystemExit(f"Choose a new output path: {output}")

    scenes = json.loads((PRESENTATION / "scenes.json").read_text())
    with TemporaryDirectory(prefix="apetown-video-") as temp:
        temp = Path(temp)
        segments = []
        captions = []
        cursor = 0
        for index, scene in enumerate(scenes, start=1):
            frame = temp / f"{index}.png"
            audio = temp / f"{index}.aiff"
            wav = temp / f"{index}.wav"
            render_frame(scene, index, len(scenes), frame)
            run("say", "-v", "Daniel", "-r", 178, "-o", audio, scene["narration"])
            run("afconvert", "-f", "WAVE", "-d", "LEI16", audio, wav)
            with wave.open(str(wav)) as recorded:
                duration = recorded.getnframes() / recorded.getframerate()
            length = math.ceil((duration + 1) * FPS) / FPS
            segment = temp / f"scene-{index}.mp4"
            run(FFMPEG, "-hide_banner", "-loglevel", "error", "-loop", "1", "-framerate", FPS, "-i", frame,
                "-i", wav, "-af", "adelay=250,apad", "-t", length, "-c:v", "libx264", "-preset", "veryfast",
                "-tune", "stillimage", "-crf", 18, "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", 48000,
                "-ac", 1, segment)
            segments.append(f"file {segment.name}")
            append_captions(captions, scene["narration"], cursor + 0.25, duration)
            cursor += length

        source = temp / "concat.txt"
        source.write_text("\n".join(segments) + "\n")
        run(FFMPEG, "-hide_banner", "-loglevel", "error", "-f", "concat", "-i", source, "-c", "copy",
            "-movflags", "+faststart", output)
        subtitles.write_text("\n".join(captions))


if __name__ == "__main__":
    main()
