# mesh the sampled horse field and render reference views (side, front 3/4, rear 3/4, head)
import bpy,json,sys,numpy as np,math
from skimage import measure
tag=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'v'
m=json.load(open('field.json'));F=np.fromfile('field.bin',dtype=np.float32).reshape(m['nz'],m['ny'],m['nx'])
v,f,n,_=measure.marching_cubes(F,0.0,spacing=(m['H'],)*3)
# (k,j,i) -> game (x,y,z) -> blender (x,-z,y)
gz=v[:,0]+m['z0'];gy=v[:,1]+m['y0'];gx=v[:,2]+m['x0'];V=np.stack([gx,-gz,gy],1)
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
me=bpy.data.meshes.new('horse');me.from_pydata(V.tolist(),[],f[:,::-1].tolist());me.update()
ob=bpy.data.objects.new('horse',me);sc.collection.objects.link(ob)
for p in me.polygons:p.use_smooth=True
mat=bpy.data.materials.new('coat');mat.use_nodes=True;bs=mat.node_tree.nodes['Principled BSDF'];bs.inputs['Base Color'].default_value=(.32,.15,.07,1);bs.inputs['Roughness'].default_value=.45;me.materials.append(mat)
print('verts',len(V),'faces',len(f))
# ground + light
bpy.ops.mesh.primitive_plane_add(size=20);g=bpy.context.object;gm=bpy.data.materials.new('g');gm.use_nodes=True;gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.5,.5,.48,1);g.data.materials.append(gm)
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs['Color'].default_value=(.55,.6,.68,1);w.node_tree.nodes['Background'].inputs['Strength'].default_value=.6
sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN'));sun.data.energy=3.5;sun.rotation_euler=(math.radians(50),0,math.radians(35));sc.collection.objects.link(sun)
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam'));sc.collection.objects.link(cam);sc.camera=cam
sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=True;sc.render.resolution_x=640;sc.render.resolution_y=480
def look(pos,tgt,lens):
    import mathutils;cam.location=pos;d=mathutils.Vector(tgt)-mathutils.Vector(pos);cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler();cam.data.lens=lens
views={'side':((4.8,0,1.1),(0,0,.95),35),'front34':((2.6,-3.2,1.5),(0,-.2,1.05),35),'rear34':((-2.4,3.2,1.4),(0,.2,1.0),35),'head':((1.15,-1.75,1.75),(0,-1.15,1.62),50),'headfront':((0,-2.35,1.72),(0,-1.2,1.62),55),'rear':((0,4.2,1.6),(0,0,1.05),40),'legs':((2.2,-1.0,.5),(0,-.1,.45),35),'front':((0,-4.2,2.1),(0,-.3,1.25),45),'headside':((1.7,-1.05,1.62),(0,-1.05,1.6),50),'siderear':((2.1,2.0,1.4),(0,.05,1.15),26)}
for k,(pos,tgt,lens) in views.items():
    look(pos,tgt,lens);sc.render.filepath=f'/home/claude/horsebuild/{tag}_{k}.png';bpy.ops.render.render(write_still=True)
# orthographic side silhouette, scaled to overlay the reference photo (1024x713, ground at y=635px, 319 px per metre)
import os
if os.environ.get('ORTHO'):
    for o in list(sc.objects):
        if o.name.startswith('Plane'):bpy.data.objects.remove(o)
    W,Hh,ppm,gpx,cx_px,cz_at=[float(v) for v in os.environ.get('ORTHO_P','1024,713,319,635,285,.72').split(',')]
    sc.render.film_transparent=True;cam.data.type='ORTHO';cam.data.ortho_scale=W/ppm
    sc.render.resolution_x=int(W);sc.render.resolution_y=int(Hh)
    cz=cz_at-(W/2-cx_px)/ppm;cy=(gpx-Hh/2)/ppm
    cam.location=(6,-cz,cy);cam.rotation_euler=(math.radians(90),0,math.radians(90))
    sc.render.filepath=f'/home/claude/horsebuild/{tag}_ortho.png';bpy.ops.render.render(write_still=True)
