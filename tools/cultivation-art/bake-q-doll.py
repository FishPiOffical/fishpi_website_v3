"""Bake the approved Q-style fisher as independent, depth-tested wardrobe pieces.

Requires SpriteKiln 0.4.0 (17ae0ea8d822b9bb543e539118516ae37d25b114), PyYAML,
NumPy and Pillow. Run this file from any directory after installing that release.
The engine and its render cache are not needed to play the game.
"""

import argparse
import json
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import yaml
from PIL import Image
from spritekiln import pipeline, spec as specifications
from spritekiln.anim import frames_of
from spritekiln.pixelize import N4, shift

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'docs/cultivation-art/eight-way/kiln/fisher.yaml'
OUTPUT = ROOT / 'public/images/cultivation/q-doll'
ANGLES = (0, 45, 90, 135, 180, 225, 270, 315)
CELL = 64
LAYERS = (
    'robe',
    'shirt',
    'face-oval-calm',
    'face-oval-keen',
    'face-square-calm',
    'face-square-keen',
    'hair-knot',
    'hair-short',
    'hair-silver',
    'hat',
    'basket',
    'sword',
)
SKIN = {
    'skin': {
        'wheat': ['#714b3d', '#9a6952', '#c48869', '#e4a883', '#f1c59e', '#ffe0b9'],
        'fair': ['#795451', '#ad796f', '#d79c8c', '#f0c2ac', '#ffdeca', '#fff0e3'],
        'umber': ['#492f2c', '#654237', '#87553e', '#a46b4d', '#bf8965', '#d9a27a'],
    },
    'blush': {
        'wheat': ['#b57865', '#d89780', '#edae93'],
        'fair': ['#c78783', '#eba7a0', '#f4c5b7'],
        'umber': ['#865140', '#aa6854', '#bf8065'],
    },
}
CLOTH = ['#153e47', '#26594d', '#367867', '#68a289', '#a6bc95']
HAIR_SILVER = ['#38464e', '#536576', '#8297a3', '#abbfc3', '#e0e4d6']
UNDER = ['#655749', '#8c7962', '#b6a48a', '#dcd0b4', '#f0e6cc']
PANTS = ['#263036', '#354349', '#505963', '#7c8789', '#acb3a7']
BLADE = ['#263d42', '#325958', '#517f7e', '#84adaa', '#b6d6cd', '#e1ebe0']
GOLD = ['#503a29', '#705238', '#a88346', '#d9b974', '#ead695']


def layer_recipe(name):
    recipe = yaml.safe_load(SOURCE.read_text())
    recipe['name'] = name
    recipe['shadow'] = None
    materials = recipe['materials']
    parts = recipe['parts']
    if name in ('robe', 'shirt'):
        materials['trousers'] = {'ramp': PANTS}
        parts['leg_L'] = {'material': 'trousers'}
        if name == 'shirt':
            materials['cloth']['ramp'] = UNDER
    elif name.startswith('face-'):
        shape, eyes = name.split('-')[1:]
        if shape == 'square':
            recipe['use'][0]['with'].update(width=1.30, jaw=1.1, chin=0.24)
            parts['jaw'] = {
                'space': 'head',
                'material': 'skin',
                'blend': 0.03,
                'prims': [{'ellipsoid': {'c': [0, 0.071, 0.038], 'r': [0.127, 0.063, 0.088]}}],
            }
        brow = {'a': [0.030, 0.150, 0.126], 'b': [0.099, 0.148, 0.110], 'r': [0.008, 0.009]}
        if eyes == 'keen':
            brow = {'a': [0.031, 0.140, 0.135], 'b': [0.112, 0.172, 0.106], 'r': [0.012, 0.011]}
            parts['eye_L']['prims'][0]['ellipsoid']['r'] = [0.038, 0.022, 0.020]
            parts['pupil_L']['prims'][0]['ellipsoid']['c'][1] -= 0.007
        parts['brow_L'] = {'space': 'head', 'material': 'eyes_dark', 'line': False, 'prims': [{'cone': brow}]}
    elif name.startswith('hair-'):
        style = name[5:]
        params = recipe['use'][1]['with']
        if style == 'knot':
            params.update(length=0.35, fringe=0.65)
            recipe['use'].append({'kit': 'bun', 'at': 'head', 'with': {'height': 0.55, 'size': 0.90}})
        if style == 'short':
            params.update(length=0.02, fringe=0.38, locks=0.28, volume=0.60)
        if style == 'silver':
            params.update(length=1.45, fringe=0.75, locks=1.05)
            materials['hair']['ramp'] = HAIR_SILVER
    elif name == 'sword':
        recipe.pop('remove')
        recipe['use'].append(
            {
                'kit': 'sword',
                'as': 'sword',
                'at': 'wrist_R',
                'with': {'length': 0.65, 'width': 0.105, 'guard': 0.21, 'tilt': 0.82},
            }
        )
        materials['steel'] = {'ramp': BLADE, 'finish': 'metal'}
        materials['gilt'] = {'ramp': GOLD}
        parts['sword_guard'] = {'material': 'gilt'}
        parts['sword_pommel'] = {'material': 'gilt'}
        parts['tassel'] = {
            'space': 'sword',
            'material': 'cloth',
            'line': False,
            'prims': [{'cone': {'a': [0, -0.064, 0], 'b': [0.041, -0.165, 0.045], 'r': [0.012, 0.028]}}],
        }
        # A separate non-dyeable blue-green ramp for the sword knot.
        materials['cloth']['ramp'] = ['#1b4749', '#316561', '#498782', '#75aaa0', '#a0c5b4']
    return recipe


def keep_part(layer, name):
    part = name.removesuffix('_L').removesuffix('_R')
    if layer in ('robe', 'shirt'):
        return part in {'torso', 'belt', 'arm', 'hand', 'leg', 'boot', 'neck'} or (
            layer == 'robe' and part in {'robe_lapel', 'coat'}
        )
    if layer.startswith('face-'):
        return part in {'head', 'head_ear', 'head_nose', 'pupil', 'cheek', 'eye', 'smile', 'brow', 'jaw'}
    if layer.startswith('hair-'):
        return part.startswith(('hair', 'bun'))
    if layer == 'sword':
        return part.startswith('sword_') or part == 'tassel'
    if layer == 'basket':
        return part in {'fish_tail', 'fish_basket'}
    return part == 'woven_hat'


def render_layer(args):
    name, work = args
    path = work / (name + '.yaml')
    path.write_text(yaml.safe_dump(layer_recipe(name), sort_keys=False))
    spec = specifications.load(str(path), size=CELL)
    spec['parts'] = {k: v for k, v in spec['parts'].items() if keep_part(name, k)}
    if not spec['parts']:
        raise ValueError(f'No parts for {name}')
    colors = np.zeros((CELL * 8, CELL * 9, 3), dtype=np.uint8)
    depth = np.zeros(colors.shape[:2], dtype=np.uint16)
    for row, yaw in enumerate(ANGLES):
        idle = frames_of(spec, 'idle', yaw)[0]
        walk = frames_of(spec, 'walk', yaw)
        for col, (env, _, _) in enumerate([idle, *walk]):
            env = dict(env, yaw=float(yaw), dir=specifications.direction_name(yaw))
            # Both calls share SpriteKiln's cached per-pixel geometry buffer.
            frame = pipeline.render_frame(spec, env, yaw, maps=False).img
            gb, _, _, _ = pipeline.render_buffers(spec, env, yaw)
            solid = frame[:, :, 3] == 255
            z = np.where(gb.gid >= 0, gb.depth, np.inf)
            # SpriteKiln outlines sit just outside the silhouette. Put each behind
            # its nearest in-bounds surface sample rather than at the camera plane.
            near = np.minimum.reduce([shift(z, dy, dx, np.inf) for dy, dx in N4])
            z = np.where(gb.gid >= 0, z, near + 0.02)
            if np.any(solid & ~np.isfinite(z)):
                raise ValueError(f'{name}: opaque pixel has no neighbouring surface')
            # Camera rays originate 20 units away. One common scale for all views,
            # bodies, and accessories; zero remains reserved for transparency.
            z = np.where(solid, z, 17.0)
            zi = np.rint((z - 17.0) * 8192).astype(np.int32)
            if np.any(solid & ((zi <= 0) | (zi >= 65535))):
                raise ValueError(f'{name}: depth out of range')
            tile = np.s_[row * CELL : (row + 1) * CELL, col * CELL : (col + 1) * CELL]
            colors[tile] = frame[:, :, :3]
            depth[tile] = np.where(solid, zi, 0)
    np.savez(work / (name + '.npz'), colors=colors, depth=depth)
    return name


def palette_map(color, layer):
    for tones in SKIN.values():
        if color in tones['wheat']:
            i = tones['wheat'].index(color)
            return color, tones['fair'][i], tones['umber'][i], False
    return color, color, color, layer == 'robe' and color in CLOTH


def pack(work, output):
    output.mkdir(parents=True, exist_ok=True)
    entries = [('#000000', '#000000', '#000000', False)]
    for layer in LAYERS:
        with np.load(work / (layer + '.npz')) as raw:
            depth = raw['depth']
            source = raw['colors'].astype(np.uint32)
        rgb = source[:, :, 0] * 65536 + source[:, :, 1] * 256 + source[:, :, 2]
        packed = np.zeros((*rgb.shape, 4), dtype=np.uint8)
        opaque = depth > 0
        for value in np.unique(rgb[opaque]):
            entry = palette_map(f'#{int(value):06x}', layer)
            if entry not in entries:
                entries.append(entry)
            if len(entries) > 256:
                raise ValueError('More than 256 palette entries')
            packed[:, :, 0][opaque & (rgb == value)] = entries.index(entry)
        packed[:, :, 1] = depth >> 8
        packed[:, :, 2] = depth & 255
        packed[:, :, 3] = opaque * 255
        Image.fromarray(packed).save(output / (layer + '.png'), optimize=True)
    palettes = {name: [item[i] for item in entries] for i, name in enumerate(['wheat', 'fair', 'umber'])}
    manifest = {
        'colors': palettes['wheat'],
        'skin': palettes,
        'dye': [i for i, e in enumerate(entries) if e[3]],
    }
    (output / 'palette.json').write_text(json.dumps(manifest, separators=(',', ':')) + '\n')
    depth = np.full((CELL, CELL), 65535)
    sprite = np.zeros((CELL, CELL, 4), dtype=np.uint8)
    palette = np.array([tuple(bytes.fromhex(col[1:])) for col in palettes['wheat']], dtype=np.uint8)
    for layer in ('robe', 'face-oval-calm', 'hair-knot'):
        src = np.array(Image.open(output / (layer + '.png')).crop((0, 64, 64, 128)))
        z = src[:, :, 1].astype(np.uint16) * 256 + src[:, :, 2]
        take = (src[:, :, 3] > 0) & (z < depth)
        sprite[take, :3] = palette[src[take, 0]]
        sprite[take, 3] = 255
        depth[take] = z[take]
    Image.fromarray(sprite).save(output / 'default.png', optimize=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--jobs', type=int, default=4)
    parser.add_argument('--output', type=Path, default=OUTPUT)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as directory:
        work = Path(directory)
        with ProcessPoolExecutor(max_workers=args.jobs) as workers:
            for layer in workers.map(render_layer, [(name, work) for name in LAYERS]):
                print(layer, flush=True)
        pack(work, args.output)
