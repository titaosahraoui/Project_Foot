"""Builds crowd.glb: a man and a woman, decimated to a few hundred triangles, each posed four ways.

The base mesh sits; three shape keys stand, clap and leap with raised arms. Vertex colour red says what a
vertex is (skin, hair, top, trousers, shoes), so the shader can dress every spectator differently.
Usage: python build_crowd.py <downloads> <players_raw.blend> <out.glb>
"""
import sys, bpy
from mathutils import Matrix, Vector
SRC,BLEND,OUT=sys.argv[-3:]
bpy.ops.wm.open_mainfile(filepath=BLEND)
scene=bpy.context.scene; rig=bpy.data.objects["Rig"]
for o in [o for o in bpy.data.objects if o.type=="MESH"]: bpy.data.objects.remove(o,do_unlink=True)
rig.animation_data_create()
for t in rig.animation_data.nla_tracks: t.mute=True
KEEP=set(b.name for b in rig.data.bones); short=lambda n:n.replace("Bip01 ","").replace(" ","")
POSES=[("sit","sit",0),("stand","idle",30),("clap","clap",60),("leap","cheerB",100)]
def region(name,z,front):
    if name=="Head": return "hair" if (z>1.71 or front>0.02) else "skin"
    if "Hand" in name: return "skin"
    if "Foot" in name or "Toe" in name: return "shoes"
    if any(k in name for k in ("Thigh","Calf","Pelvis")): return "legs"
    return "top"
CODE={"skin":0.0,"hair":0.25,"top":0.5,"legs":0.75,"shoes":1.0}
out=[]
def build(path,name,target):
    before=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=path)
    new=[o for o in bpy.data.objects if o not in before]
    arm=next(o for o in new if o.type=="ARMATURE"); src=next(o for o in new if o.type=="MESH")
    opaque=[i for i,m in enumerate(src.data.materials) if "opacity" not in m.name]
    owner={}
    for b in arm.data.bones:
        p=b
        while p and short(p.name) not in KEEP: p=p.parent
        owner[b.name]=short(p.name) if p else "Pelvis"
    faces=[p for p in src.data.polygons if p.material_index in opaque]
    ids=sorted({v for p in faces for v in p.vertices}); re={v:i for i,v in enumerate(ids)}
    me=bpy.data.meshes.new(name); me.from_pydata([src.matrix_world@src.data.vertices[v].co for v in ids],[],[[re[v] for v in p.vertices] for p in faces])
    ob=bpy.data.objects.new(name,me); scene.collection.objects.link(ob)
    gs={n:ob.vertex_groups.new(name=n) for n in KEEP}
    for v in ids:
        tot={}
        for g in src.data.vertices[v].groups:
            b=owner[src.vertex_groups[g.group].name]; tot[b]=tot.get(b,0)+g.weight
        for b,w in tot.items(): gs[b].add([re[v]],w,"REPLACE")
    for o in new: bpy.data.objects.remove(o,do_unlink=True)
    # An even skin first: decimating the avatar directly spends every triangle on fingers and eyelids.
    from mathutils.kdtree import KDTree
    tree=KDTree(len(me.vertices)); [tree.insert(v.co,v.index) for v in me.vertices]; tree.balance()
    weights=[[(g.group,g.weight) for g in v.groups] for v in me.vertices]
    bpy.context.view_layer.objects.active=ob; ob.select_set(True)
    r=ob.modifiers.new("r","REMESH"); r.mode="VOXEL"; r.voxel_size=0.022; bpy.ops.object.modifier_apply(modifier="r")
    d=ob.modifiers.new("d","DECIMATE"); tris=sum(len(p.vertices)-2 for p in ob.data.polygons); d.ratio=target/tris; d.use_collapse_triangulate=True
    d.use_symmetry=True; d.symmetry_axis="X"
    bpy.ops.object.modifier_apply(modifier="d")
    ob.vertex_groups.clear(); gs=[ob.vertex_groups.new(name=n) for n in KEEP]
    for v in ob.data.vertices:
        _,i,_=tree.find(v.co)
        for g,w in weights[i]: gs[g].add([v.index],w,"REPLACE")
    me=ob.data
    # What each vertex is, from the bone that moves it most and where it is.
    codes=[]
    for v in me.vertices:
        g=max(v.groups,key=lambda g:g.weight); codes.append(CODE[region(ob.vertex_groups[g.group].name,v.co.z,v.co.y)])
    ob.modifiers.new("a","ARMATURE").object=rig
    shapes=[]
    for pose,clip,frame in POSES:
        rig.animation_data.action=bpy.data.actions[clip]; scene.frame_set(frame)
        e=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); shapes.append([v.co.copy() for v in e.vertices])
    # Feet on the floor in every pose; the seat puts the hips where the chair is.
    ob.modifiers.clear(); ob.vertex_groups.clear()
    for v,c in zip(me.vertices,shapes[0]): v.co=c
    ob.shape_key_add(name="Basis")
    for (pose,_,_),co in list(zip(POSES,shapes))[1:]:
        k=ob.shape_key_add(name=pose)
        for i,c in enumerate(co): k.data[i].co=c
    ca=me.color_attributes.new("Color","FLOAT_COLOR","POINT")
    for i,c in enumerate(codes): ca.data[i].color=(c,c,c,1)
    me.color_attributes.active_color=ca
    print("CROWD",name,len(me.vertices),len(me.polygons)); out.append(ob)
build(SRC+"/heads/A10_Male_Adult_10.fbx","man",340)
build(SRC+"/crowd/Female_Adult_01.fbx","woman",340)
build(SRC+"/heads/A10_Male_Adult_10.fbx","man_far",170)
build(SRC+"/crowd/Female_Adult_01.fbx","woman_far",170)
bpy.ops.object.select_all(action="DESELECT")
for o in out: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT,export_format="GLB",use_selection=True,export_morph=True,export_morph_normal=False,export_animations=False,export_normals=False,export_vertex_color="ACTIVE",export_materials="NONE",export_yup=True)
