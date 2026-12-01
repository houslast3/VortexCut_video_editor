"""Generate the procedural video clips and showreel used by the GitHub showcase."""

from __future__ import annotations

import argparse
import math
import os
from collections.abc import Callable
from pathlib import Path

import imageio.v2 as imageio
import numpy as np
from PIL import Image, ImageDraw, ImageFont


WIDTH = 1280
HEIGHT = 720
FPS = 24
CLIP_SECONDS = 5
SHOWREEL_SECONDS = 13
X, Y = np.meshgrid(
    np.linspace(-1, 1, WIDTH, dtype=np.float32),
    np.linspace(-1, 1, HEIGHT, dtype=np.float32),
)


def _to_rgb(red: np.ndarray, green: np.ndarray, blue: np.ndarray) -> np.ndarray:
    """Combine normalized color channels into an 8-bit RGB frame."""
    return np.ascontiguousarray(
        np.clip(np.stack((red, green, blue), axis=-1) * 255, 0, 255).astype(np.uint8)
    )


def aurora_frame(time: float) -> np.ndarray:
    """Create moving cyan and violet aurora bands on a dark blue background."""
    center = 0.22 * np.sin(X * 2.4 + time * 0.85) + 0.08 * np.sin(X * 5 - time)
    band = np.exp(-np.square((Y - center) / 0.19))
    second_center = -0.36 + 0.17 * np.sin(X * 1.7 - time * 0.55)
    second_band = np.exp(-np.square((Y - second_center) / 0.24))
    glow = 0.5 + 0.5 * np.sin(X * 3.1 + time * 0.7)

    red = 0.015 + band * (0.12 + 0.15 * glow) + second_band * 0.16
    green = 0.025 + band * (0.40 + 0.25 * glow) + second_band * 0.08
    blue = 0.09 + band * 0.52 + second_band * 0.43
    return _to_rgb(red, green, blue)


def amber_frame(time: float) -> np.ndarray:
    """Create a slowly orbiting amber light with a fine luminous ring."""
    center_x = 0.27 * np.sin(time * 0.9)
    center_y = 0.13 * np.cos(time * 0.72)
    distance = np.sqrt(np.square((X - center_x) * 0.88) + np.square((Y - center_y) * 1.18))
    core = np.exp(-np.square(distance / 0.40))
    haze = np.exp(-np.square(distance / 0.95))
    ring = np.exp(-np.square((distance - 0.64) / 0.025))

    red = 0.018 + core * 0.88 + haze * 0.34 + ring * 0.30
    green = 0.012 + core * 0.34 + haze * 0.12 + ring * 0.19
    blue = 0.025 + core * 0.055 + haze * 0.08
    return _to_rgb(red, green, blue)


def prism_frame(time: float) -> np.ndarray:
    """Create colorful orbiting rings over a deep teal background."""
    center_x = 0.34 * np.cos(time * 0.75)
    center_y = 0.22 * np.sin(time * 0.9)
    dx = X - center_x
    dy = (Y - center_y) * 1.2
    distance = np.sqrt(np.square(dx) + np.square(dy))
    angle = np.arctan2(dy, dx)
    ring = np.exp(-np.square((distance - 0.55) / 0.28))
    wave = 0.5 + 0.5 * np.sin(distance * 32 - time * 2.4 + angle * 2)

    red = 0.012 + ring * (0.18 + 0.58 * wave)
    green = 0.035 + ring * (0.20 + 0.48 * (1 - wave))
    blue = 0.055 + ring * (0.34 + 0.45 * (0.5 + 0.5 * np.sin(angle + time)))
    return _to_rgb(red, green, blue)


def _blend(outgoing: np.ndarray, incoming: np.ndarray, mask: np.ndarray) -> np.ndarray:
    alpha = mask[..., None]
    return np.ascontiguousarray(
        np.clip(outgoing * (1 - alpha) + incoming * alpha, 0, 255).astype(np.uint8)
    )


def iris_transition(outgoing: np.ndarray, incoming: np.ndarray, progress: float) -> np.ndarray:
    """Reveal the next image from the center with a soft circular edge."""
    softness = 10.0
    max_radius = math.hypot(WIDTH, HEIGHT) / 2
    edge = progress * (max_radius + 2 * softness) - softness
    distance = np.sqrt(np.square(X * WIDTH / 2) + np.square(Y * HEIGHT / 2))
    mask = np.clip((edge - distance) / softness + 0.5, 0, 1).astype(np.float32)
    return _blend(outgoing, incoming, mask)


def wipe_transition(outgoing: np.ndarray, incoming: np.ndarray, progress: float) -> np.ndarray:
    """Reveal the next image from left to right with a soft vertical edge."""
    softness = 10.0
    edge = progress * (WIDTH + 2 * softness) - softness
    x_pixels = (X + 1) * WIDTH / 2
    mask = np.clip((edge - x_pixels) / softness + 0.5, 0, 1).astype(np.float32)
    return _blend(outgoing, incoming, mask)


def _font(size: int) -> ImageFont.ImageFont:
    candidates = [
        Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts" / "arialbd.ttf",
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
    ]
    for candidate in candidates:
        if candidate.is_file():
            return ImageFont.truetype(str(candidate), size=size)
    return ImageFont.load_default(size=size)


def _title_card(frame: np.ndarray, title: str, subtitle: str) -> np.ndarray:
    base = Image.fromarray(frame, mode="RGB").convert("RGBA")
    overlay = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    top = int(HEIGHT * 0.70)
    draw.rounded_rectangle(
        (0, top, WIDTH, int(HEIGHT * 0.91)),
        radius=18,
        fill=(4, 10, 22, 158),
    )

    title_font = _font(58)
    subtitle_font = _font(26)
    title_box = draw.textbbox((0, 0), title, font=title_font)
    subtitle_box = draw.textbbox((0, 0), subtitle, font=subtitle_font)
    title_x = (WIDTH - (title_box[2] - title_box[0])) // 2
    subtitle_x = (WIDTH - (subtitle_box[2] - subtitle_box[0])) // 2
    draw.text((title_x, top + 20), title, font=title_font, fill=(255, 255, 255, 255))
    draw.text(
        (subtitle_x, top + 94),
        subtitle,
        font=subtitle_font,
        fill=(225, 238, 248, 220),
    )
    return np.ascontiguousarray(np.asarray(Image.alpha_composite(base, overlay).convert("RGB")))


def _showreel_frame(time: float) -> np.ndarray:
    if time < 4:
        frame = aurora_frame(time)
        title = ("LIGHT IN MOTION", "AURORA / COLOR / LIGHT")
    elif time < 5:
        progress = time - 4
        frame = iris_transition(aurora_frame(time), amber_frame(progress), progress)
        title = ("LIGHT IN MOTION", "AURORA / COLOR / LIGHT")
    elif time < 8:
        frame = amber_frame(time - 4)
        title = ("COLOR / RHYTHM / MOTION", "AMBER / PULSE / FORM")
    elif time < 9:
        progress = time - 8
        frame = wipe_transition(amber_frame(time - 4), prism_frame(progress), progress)
        title = ("COLOR / RHYTHM / MOTION", "AMBER / PULSE / FORM")
    else:
        frame = prism_frame(time - 8)
        title = ("VORTEXCUT  |  CREATE WITHOUT LIMITS", "THREE GENERATED VISUAL WORLDS")

    if 0.6 <= time <= 3.7:
        return _title_card(frame, *title)
    if 4.7 <= time <= 7.7:
        return _title_card(frame, *title)
    if 9 <= time <= 12.7:
        return _title_card(frame, *title)
    return frame


def _write_video(
    path: Path,
    frames: range,
    make_frame: Callable[[float], np.ndarray],
) -> None:
    with imageio.get_writer(
        str(path),
        fps=FPS,
        codec="libx264",
        quality=8,
        macro_block_size=1,
        ffmpeg_params=["-movflags", "+faststart"],
    ) as writer:
        for index in frames:
            writer.append_data(make_frame(index / FPS))


def generate(output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    clips = [
        ("aurora-loop.mp4", aurora_frame),
        ("amber-motion.mp4", amber_frame),
        ("prism-orbit.mp4", prism_frame),
    ]
    for filename, make_frame in clips:
        path = output_dir / filename
        print(f"Gerando {path.name}...")
        _write_video(path, range(FPS * CLIP_SECONDS), make_frame)

    showreel = output_dir / "vortexcut-showreel.mp4"
    print(f"Gerando {showreel.name}...")
    _write_video(showreel, range(FPS * SHOWREEL_SECONDS), _showreel_frame)
    print(f"Concluído: {output_dir}")


def main() -> None:
    default_output = Path(__file__).resolve().parents[2] / "media" / "demo"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=default_output,
        help="Pasta de saída (padrão: GITHUB/media/demo).",
    )
    args = parser.parse_args()
    generate(args.output_dir.expanduser().resolve())


if __name__ == "__main__":
    main()
