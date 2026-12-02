"""
The kitchen table under the Studies focus timer: a warm oak tabletop with
its grain running across, seen at the timer's height, rendered with Cycles
to apps/mfe-studies/public/focus/kitchen-table.webp. The Focus card fades it
into the card before the writing (focus-tab.css).

    python3 tools/scene-models/kitchen_table.py -- apps/mfe-studies/public/focus/kitchen-table.webp
"""

import sys, bpy
from mathutils import Vector
out = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.samples=64; sc.cycles.use_denoising=False
sc.render.resolution_x=1600; sc.render.resolution_y=1000
bpy.ops.mesh.primitive_plane_add(size=12)
plane = bpy.context.active_object
m = bpy.data.materials.new('wood'); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; Lk=nt.links
bsdf=N['Principled BSDF']
tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(0.1,1.0,1)
Lk.new(tc.outputs['Object'], mp.inputs['Vector'])
noise=N.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value=1.6; noise.inputs['Detail'].default_value=6
Lk.new(mp.outputs['Vector'], noise.inputs['Vector'])
wave=N.new('ShaderNodeTexWave'); wave.wave_type='BANDS'; wave.bands_direction='Y'
wave.inputs['Scale'].default_value=4.5; wave.inputs['Distortion'].default_value=14; wave.inputs['Detail'].default_value=6; wave.inputs['Detail Scale'].default_value=0.8
Lk.new(mp.outputs['Vector'], wave.inputs['Vector'])
mix=N.new('ShaderNodeMix'); mix.data_type='FLOAT'; mix.inputs['Factor'].default_value=0.5
Lk.new(wave.outputs['Fac'], mix.inputs['A']); Lk.new(noise.outputs['Fac'], mix.inputs['B'])
ramp=N.new('ShaderNodeValToRGB'); cr=ramp.color_ramp
cr.elements[0].position=0.3; cr.elements[0].color=(0.22,0.085,0.025,1)
cr.elements[1].position=0.8; cr.elements[1].color=(0.60,0.30,0.10,1)
Lk.new(mix.outputs['Result'], ramp.inputs['Fac']); Lk.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Roughness'].default_value=0.42
bump=N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=0.05
Lk.new(mix.outputs['Result'], bump.inputs['Height']); Lk.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
plane.data.materials.append(m)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.lens=40; cam.location=(0,-3.4,2.3)
cam.rotation_euler=(Vector((0,0.6,0))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.dof.use_dof=True; cam.data.dof.focus_distance=3.0; cam.data.dof.aperture_fstop=2.0
w = bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
w.node_tree.nodes['Background'].inputs[0].default_value=(1,0.92,0.82,1); w.node_tree.nodes['Background'].inputs[1].default_value=0.5
L = bpy.data.objects.new('L', bpy.data.lights.new('L','AREA')); L.data.energy=350; L.data.size=4; L.location=(-3,1,4); sc.collection.objects.link(L)
L.rotation_euler=(Vector((0,-1,0))-L.location).to_track_quat('-Z','Y').to_euler()
sc.view_settings.view_transform='Standard'
sc.render.image_settings.file_format='WEBP'; sc.render.image_settings.quality=78
sc.render.filepath=out; bpy.ops.render.render(write_still=True)
