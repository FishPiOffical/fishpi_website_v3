"""Pack raw output from render.mjs into the game atlas and its compass preview."""
import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CELL = (64, 96)
FRAMES = 8
DIRECTIONS = ("S", "SE", "E", "NE", "N", "NW", "W", "SW")
COMPASS = (("NW", "N", "NE"), ("W", "", "E"), ("SW", "S", "SE"))


def load_sheet(path):
    raw = path.read_bytes()
    stride = CELL[0] * CELL[1] * 4
    if len(raw) != 8 * FRAMES * stride:
        raise ValueError("Expected eight directions and eight RGBA frames per direction")
    sheet = Image.new("RGBA", (CELL[0] * FRAMES, CELL[1] * len(DIRECTIONS)))
    for index in range(FRAMES * len(DIRECTIONS)):
        start = index * stride
        frame = Image.frombytes("RGBA", CELL, raw[start:start + stride])
        bounds = frame.getbbox()
        if not bounds or bounds[0] == 0 or bounds[1] == 0 or bounds[2] == CELL[0] or bounds[3] == CELL[1]:
            raise ValueError(f"Empty or edge-touching frame at index {index}")
        direction, step = divmod(index, FRAMES)
        sheet.paste(frame, (step * CELL[0], direction * CELL[1]))
    return sheet


def compass_frame(sheet, step):
    tile_width, tile_height = 140, 160
    page = Image.new("RGB", (tile_width * 3, tile_height * 3), "#e5e8dc")
    draw = ImageDraw.Draw(page)
    font = ImageFont.load_default(size=15)
    for row, directions in enumerate(COMPASS):
        for column, key in enumerate(directions):
            x, y = column * tile_width, row * tile_height
            draw.rectangle((x + 1, y + 1, x + tile_width - 2, y + tile_height - 2), fill="#eff0e6")
            if not key:
                cx, cy = x + tile_width // 2, y + tile_height // 2
                for dx, dy in ((0,-1),(1,0),(0,1),(-1,0)):
                    draw.line((cx + 8*dx, cy + 8*dy, cx + 20*dx, cy + 20*dy), fill="#819283", width=2)
                draw.ellipse((cx-3,cy-3,cx+3,cy+3), fill="#476857")
                continue
            direction = DIRECTIONS.index(key)
            left, top = step * CELL[0], direction * CELL[1]
            frame = sheet.crop((left, top + 11, left + 64, top + 87)).resize((128, 152), Image.Resampling.NEAREST)
            page.paste(frame, (x+6, y-1), frame)
            draw.text((x+8, y+5), key, font=font, fill="#536b5e")
    return page


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("rgba", type=Path)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    args.directory.mkdir(parents=True, exist_ok=True)
    sheet = load_sheet(args.rgba)
    sheet.save(args.directory / "walk.png", optimize=True)
    frames = [compass_frame(sheet, step) for step in range(FRAMES)]
    colors = frames[0].quantize(256)
    indexed = [im.quantize(palette=colors, dither=Image.Dither.NONE) for im in frames]
    indexed[0].save(args.directory / "walk.gif", save_all=True, append_images=indexed[1:],
                    loop=0, duration=120, disposal=1, optimize=False)


if __name__ == "__main__":
    main()
