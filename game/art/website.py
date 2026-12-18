"""Render the Little Acres website meadow with the farm's packed sculpts.
Run blender -b --factory-startup -P art/website.py from game/. Pass -- draft for a quick preview.
"""
import base64
import json
import math
from pathlib import Path
import random
import sys

import bpy
import numpy as np

draft = 'draft' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4 if draft else 32
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = 2880
scene.render.resolution_y = 1280
scene.render.resolution_percentage = 40 if draft else 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.quality = 90
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(Path(__file__).resolve().parents[2] / 'site/assets/meadow.webp')
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.world = bpy.data.worlds.new('Sky')
scene.world.color = (1.04, 1.16, 1.30)
bpy.ops.object.light_add(type='SUN', rotation=(.50, -.60, -.12))
sun = bpy.context.object.data
sun.energy = 4
sun.angle = .18
sun.color = (1, .86, .64)
bpy.ops.object.camera_add(rotation=(math.pi / 2, 0, 0), location=(0, 0, .64))
scene.camera = bpy.context.object
camera = scene.camera.data
camera.lens = 36
camera.shift_x = -.205
camera.shift_y = .068
camera.dof.use_dof = True
camera.dof.focus_distance = 5.9
camera.dof.aperture_fstop = .92
random.seed(7)
uniform = random.uniform
mat = bpy.data.materials.new('Paint')
mat.use_nodes = True
nt = mat.node_tree
paint = nt.nodes.new('ShaderNodeVertexColor')
paint.layer_name = 'paint'
shader = nt.nodes.get('Principled BSDF')
shader.inputs['Roughness'].default_value = .74
nt.links.new(paint.outputs[0], shader.inputs[0])
models = {}

# Same channel packing as kit.py. Turn the game's y-up axes into Blender's z-up.
def model(name, coat):
    if (name, coat) in models:
        return models[name, coat]
    data = json.loads((Path(__file__).parent / '../src/world/sculpt/data' / (name + '.json')).read_text())
    lod = data['lods'][0]
    n, k = lod['nv'], lod['nt'] * 3
    raw = np.frombuffer(base64.b64decode(lod['data']), dtype=np.uint8).astype(int)
    delta = raw[:3*n] + raw[3*n:6*n]*256
    pos = ((delta >> 1) ^ -(delta & 1)).reshape(3, n).cumsum(1).T
    pos = lod['min'] + pos * (np.array(lod['max']) - lod['min']) / 4095
    def channels(start):
        return raw[start:start+n*3].reshape(3, n).cumsum(1).T % 256
    normal = (channels(6*n) - 64) / 63
    colours = (channels((9+coat*3)*n) / 127 + .055) / 1.055
    colours = colours ** 2.4
    colours = np.maximum(0, colours * 1.18 - colours.mean(1, keepdims=True)*.18)
    back = raw[-2*k:-k] + raw[-k:]*256
    indices = (back == 0).cumsum() - (back == 0) - back
    def axes(a):
        return a[:, [0, 2, 1]] * [1, -1, 1]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(axes(pos).tolist(), [], indices.reshape(-1, 3).tolist())
    mesh.shade_smooth()
    mesh.normals_split_custom_set_from_vertices(axes(normal).tolist())
    attr = mesh.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT')
    attr.data.foreach_set('color', np.column_stack((colours, np.ones(n))).ravel())
    mesh.materials.append(mat)
    models[name, coat] = mesh
    return mesh

def put(name, x, y, scale=1, angle=0, z=0, coat=0):
    ob = bpy.data.objects.new(name, model(name, coat))
    scene.collection.objects.link(ob)
    ob.location = (x, y, z)
    ob.rotation_euler.z = angle
    ob.scale = (scale,)*3 if isinstance(scale, (float, int)) else scale
    return ob

def hill(x, y, z, size, colour):
    bpy.ops.mesh.primitive_uv_sphere_add(location=(x, y, z))
    ob = bpy.context.object
    ob.scale = size
    ob.data.shade_smooth()
    m = bpy.data.materials.new('Meadow')
    m.use_nodes = True
    nt = m.node_tree
    light = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixRGB')
    mix.inputs[1].default_value = (.23, .20, .16, 1)
    mix.inputs[2].default_value = (*colour, 1)
    nt.links.new(light.outputs[0], mix.inputs[0])
    nt.links.new(mix.outputs[0], nt.nodes.get('Principled BSDF').inputs[0])
    ob.data.materials.append(m)

hill(0, 12, -1, (75, 65, 1), (.32, .56, .072))
for i in range(8):
    hill(-32 + 7*i, 35 + uniform(-2, 2), -2, (9, 8, uniform(2.5, 4.2)), (.31, uniform(.55,.75), .18))
put('barn', 2.37, 20, .95, -.48)
put('treeOak', 3.98, 12.2, 2.28)
put('treeBlossom', -2.48, 19, 1.1)
for i in range(28):
    x = uniform(-23, 11)
    if x < -17 or x > -5: put(random.choice(['treeOak', 'treeBirch', 'treePine']), x, uniform(23, 29), uniform(.45, 1.1))
for x, y in [(-13, 18),(-14,19),(-5.1, 15),(-4.5,15),(3, 11),(3.4,10.6)]:
    put('treeOak' if x < -9 else 'bush', x, y, uniform(.85,1.3))
for i in range(8):
    x, y = -4.2 + i*1.14, 9.4-i*.24
    if i < 2: continue
    put('fencePost', x, y, .9, coat=i%4)
    if i > 2:
        for z in (.32,.65):
            put('fenceRail', x-1.14, y+.24, (1.18,.9,.9), -.207, z, i%4)
put('goat', -.13, 6.6, 1.12, -.40)
put('chicken', -1.05, 5.95, 1.02, .48)
put('rabbit', .77, 5.97, .98, -.41, coat=3)
put('chick', -1.27, 5.62, 1.4, .69)
put('chick', -.7, 5.43, 1.3, -.5)
for i in range(1800):
    x, y = uniform(-9, 4), uniform(3.1, 14)
    if -1.55 < x < 1.15 and 4.3 < y < 7.25: continue
    put('grassTuft', x, y, uniform(.16,.66), uniform(-3,3))
for i in range(180):
    x, y = uniform(-8, 3.5), uniform(3.6, 13)
    if -1.54 < x < 1.21 and y < 7: continue
    put(random.choice(['daisies', 'clover', 'buttercups']), x, y, uniform(.42,1), uniform(-3,3))
for x, y in [(-2.77, 4.1),(-1.82, 5.2),(.25,4.8),(1.24,5.2)]:
    put('daisies', x, y, .93)
bpy.ops.render.render(write_still=True)
