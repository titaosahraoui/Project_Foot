"""Builds players.glb: one footballer body, seven interchangeable heads, one 22-bone rig and its clips.

Usage: python build_players.py <downloads> <out.glb>
Sources: Microsoft Rocketbox (MIT) for bodies, heads and most clips; CMU mocap (subject 10) for the kick.
"""
import sys, math
import bpy
from mathutils import Matrix, Vector, Quaternion

SRC, OUT = sys.argv[-2], sys.argv[-1]
FPS = 30
SIDE = [f"Bip01 {s} {b}" for s in "LR" for b in ("Clavicle", "UpperArm", "Forearm", "Hand", "Thigh", "Calf", "Foot", "Toe0")]
BONES = ["Bip01 Pelvis", "Bip01 Spine", "Bip01 Spine1", "Bip01 Spine2", "Bip01 Neck", "Bip01 Head"] + SIDE
short = lambda n: n.replace("Bip01 ", "").replace(" ", "")

# name -> (avatar fbx, head material prefix)
HEADS = {
    "short": ("avatars/Sports_Male_02.fbx", "m301_head"),
    "dreads": ("avatars/Sports_Male_03.fbx", "m300_head"),
    "crop": ("heads/A12_Male_Adult_12.fbx", "m007_head"),
    "wavy": ("heads/A20_Male_Adult_20.fbx", "m027_head"),
    "fade": ("heads/A07_Male_Adult_07.fbx", "m013_head"),
    "thick": ("heads/A10_Male_Adult_10.fbx", "m024_head"),
    "curls": ("heads/A04_Male_Adult_04.fbx", "m006_head"),
}
BODY = ("avatars/Sports_Male_03.fbx", "m300_body")

# clip -> (file, first frame, last frame, loops)
CLIPS = {
    "idle": ("m_idle_neutral_01", 1, 121, True),
    "ready": ("m_idle_shake_leg_01", None, None, True),
    "walk": ("m_walk_neutral", None, None, True),
    "jog": ("m_run_slow_01", None, None, True),
    "run": ("m_run_neutral", None, None, True),
    "sprint": ("m_run_fast_01", None, None, True),
    "stop": ("m_run_stop", None, None, False),
    "cheerA": ("m_cheer_03", None, None, True),
    "cheerB": ("m_cheer_04", None, None, True),
    "cheerC": ("m_cheer_05", None, None, True),
    "clap": ("m_claphands_01", None, None, True),
    "sit": ("m_sit_chair_idle_neutral_01", 1, 61, True),
}


def import_file(path):
    before = set(bpy.data.objects)
    if path.endswith(".bvh"):
        bpy.ops.import_anim.bvh(filepath=path)
    else:
        bpy.ops.import_scene.fbx(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    return next(o for o in new if o.type == "ARMATURE"), [o for o in new if o.type == "MESH"], new


def remove(objects):
    for o in objects:
        bpy.data.objects.remove(o, do_unlink=True)


def rigid(m):
    """A matrix without scale."""
    loc, rot, _ = m.decompose()
    return Matrix.Translation(loc) @ rot.to_matrix().to_4x4()


def world_rest(arm):
    return {b.name: rigid(arm.matrix_world @ b.matrix_local) for b in arm.data.bones}


def world_pose(arm, names):
    return {n: rigid(arm.matrix_world @ arm.pose.bones[n].matrix) for n in names}


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS

# ---- The relaxed hand: finger angles borrowed from the idle clip ----
idle, _, objs = import_file(f"{SRC}/anims/m_idle_neutral_01.fbx")
scene.frame_set(1)
FINGERS = {}
for pb in idle.pose.bones:
    if "Finger" in pb.name and pb.parent:
        FINGERS[pb.name] = (rigid(pb.parent.matrix).inverted() @ rigid(pb.matrix)).to_quaternion()
remove(objs)

# ---- The rig ----
source, meshes, objs = import_file(f"{SRC}/{BODY[0]}")
REST = {n: m for n, m in world_rest(source).items() if n in BONES}
PARENT = {}
for n in BONES:
    p = source.data.bones[n].parent
    while p and p.name not in BONES:
        p = p.parent
    PARENT[n] = p.name if p else None
remove(objs)

data = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Rig", data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for n in BONES:
    eb = data.edit_bones.new(short(n))
    eb.head, eb.tail = (0, 0, 0), (0, 0.1, 0)
    eb.matrix = REST[n]
    if PARENT[n]:
        eb.parent = data.edit_bones[short(PARENT[n])]
bpy.ops.object.mode_set(mode="OBJECT")


# ---- Meshes ----
def take_part(path, material, name):
    """One material's faces from an avatar, hands relaxed, weights moved onto the 22 bones."""
    arm, ms, objs = import_file(path)
    for pb in arm.pose.bones:
        if pb.name in FINGERS:
            rest = (rigid(pb.parent.bone.matrix_local).inverted() @ rigid(pb.bone.matrix_local)).to_quaternion()
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = rest.inverted() @ FINGERS[pb.name]
    bpy.context.view_layer.update()
    src = ms[0]
    owner = {}
    for b in arm.data.bones:
        p = b
        while p.name not in BONES:
            p = p.parent
        owner[b.name] = p.name
    evaluated = src.evaluated_get(bpy.context.evaluated_depsgraph_get())
    posed = evaluated.to_mesh()
    world = src.matrix_world
    normal_m = world.to_3x3().inverted().transposed()
    index = next(i for i, m in enumerate(src.data.materials) if m.name.startswith(material))
    faces = [p for p in posed.polygons if p.material_index == index]
    ids = sorted({v for p in faces for v in p.vertices})
    remap = {v: i for i, v in enumerate(ids)}
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([world @ posed.vertices[v].co for v in ids], [], [[remap[v] for v in p.vertices] for p in faces])
    uv_in, uv_out = posed.uv_layers[0].data, mesh.uv_layers.new(name="UVMap").data
    normals, k = [], 0
    for p in faces:
        for li in p.loop_indices:
            uv_out[k].uv = uv_in[li].uv
            normals.append((normal_m @ posed.corner_normals[li].vector).normalized())
            k += 1
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    mesh.normals_split_custom_set(normals)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    groups = {n: obj.vertex_groups.new(name=short(n)) for n in BONES}
    for v in ids:
        total = {}
        for g in src.data.vertices[v].groups:
            bone = owner.get(src.vertex_groups[g.group].name)
            if bone:
                total[bone] = total.get(bone, 0) + g.weight
        best = sorted(total.items(), key=lambda x: -x[1])[:4]
        s = sum(w for _, w in best) or 1
        for bone, w in best:
            groups[bone].add([remap[v]], w / s, "REPLACE")
    mat = bpy.data.materials.get("Kit" if name == "body" else "Head") or bpy.data.materials.new("Kit" if name == "body" else "Head")
    mesh.materials.append(mat)
    evaluated.to_mesh_clear()
    remove(objs)
    obj.parent = rig
    obj.modifiers.new("Armature", "ARMATURE").object = rig
    print("PART", name, len(ids), sum(len(p) - 2 for p in ([list(f.vertices) for f in mesh.polygons])))
    return obj


take_part(f"{SRC}/{BODY[0]}", BODY[1], "body")
for name, (path, material) in HEADS.items():
    take_part(f"{SRC}/{path}", material, f"head_{name}")


# ---- Clips ----
def write_action(name, poses, info):
    """`poses`: one dict per frame of bone -> world matrix. Writes parent-relative rotations and the pelvis position."""
    action = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = action
    last = {}
    for f, pose in enumerate(poses):
        for n in BONES:
            pb = rig.pose.bones[short(n)]
            pb.rotation_mode = "QUATERNION"
            r = REST[n].to_quaternion()
            p = PARENT[n]
            if p:
                rest_local = REST[p].to_quaternion().inverted() @ r
                q = rest_local.inverted() @ (pose[p].to_quaternion().inverted() @ pose[n].to_quaternion())
            else:
                q = r.inverted() @ pose[n].to_quaternion()
                pb.location = r.inverted() @ (pose[n].translation - REST[n].translation)
                pb.keyframe_insert("location", frame=f)
            if n in last and last[n].dot(q) < 0:
                q.negate()
            last[n] = q.copy()
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=f)
    action["info"] = info
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, action)
    strip.name = name
    rig.animation_data.action = None
    print("CLIP", name, len(poses), info)


def in_place(poses, loops):
    """Removes forward travel, keeping the bob and sway around it. Returns the travel speed in m/s."""
    a, b = poses[0]["Bip01 Pelvis"].translation.copy(), poses[-1]["Bip01 Pelvis"].translation.copy()
    n = len(poses) - 1
    for i, pose in enumerate(poses):
        shift = a.lerp(b, i / n)
        shift.z = 0
        for m in pose.values():
            m.translation = m.translation - shift
    d = b - a
    d.z = 0
    return d.length / (n / FPS)


for name, (file, first, last, loops) in CLIPS.items():
    arm, _, objs = import_file(f"{SRC}/anims/{file}.fbx")
    f0, f1 = map(int, arm.animation_data.action.frame_range)
    f0, f1 = first or f0, last or f1
    poses = []
    for f in range(f0, f1 + 1):
        scene.frame_set(f)
        poses.append(world_pose(arm, BONES))
    remove(objs)
    speed = in_place(poses, loops)
    write_action(name, poses, f"speed={speed:.3f}")

# ---- The kick: CMU subject 10, retargeted by matching T-pose limb directions ----
MAP = {
    "Bip01 Pelvis": "Hips", "Bip01 Spine": "LowerBack", "Bip01 Spine1": "Spine", "Bip01 Spine2": "Spine1",
    "Bip01 Neck": "Neck1", "Bip01 Head": "Head",
}
for s, side in (("L", "Left"), ("R", "Right")):
    MAP |= {
        f"Bip01 {s} Clavicle": f"{side}Shoulder", f"Bip01 {s} UpperArm": f"{side}Arm", f"Bip01 {s} Forearm": f"{side}ForeArm",
        f"Bip01 {s} Hand": f"{side}Hand", f"Bip01 {s} Thigh": f"{side}UpLeg", f"Bip01 {s} Calf": f"{side}Leg",
        f"Bip01 {s} Foot": f"{side}Foot", f"Bip01 {s} Toe0": f"{side}ToeBase",
    }
NEXT = {}
for s in "LR":
    NEXT |= {f"Bip01 {s} UpperArm": f"Bip01 {s} Forearm", f"Bip01 {s} Forearm": f"Bip01 {s} Hand",
             f"Bip01 {s} Thigh": f"Bip01 {s} Calf", f"Bip01 {s} Calf": f"Bip01 {s} Foot"}


def retarget_kick(name, file, contact, before, after):
    arm, _, objs = import_file(f"{SRC}/cmu/{file}.bvh")
    scene.frame_set(1)
    t = {n: rigid(arm.matrix_world @ arm.pose.bones[MAP[n]].matrix) for n in BONES}
    scale = REST["Bip01 Pelvis"].translation.z / t["Bip01 Pelvis"].translation.z
    base = {}
    for n in BONES:
        r = REST[n].to_quaternion()
        ref = n if n in NEXT else {"Hand": "Forearm", "Foot": None, "Toe0": None}.get(n.split()[-1])
        if ref in ("Forearm",):
            ref = n.replace("Hand", "Forearm")
        if ref:
            want = t[NEXT[ref]].translation - t[ref].translation
            have = REST[NEXT[ref]].translation - REST[ref].translation
            r = have.rotation_difference(want) @ r
        base[n] = t[n].to_quaternion().inverted() @ r
    poses = []
    step = 4  # 120 Hz capture to 30 fps
    for f in range(contact - before * step, contact + after * step + 1, step):
        scene.frame_set(f)
        pose = {}
        for n in BONES:
            m = rigid(arm.matrix_world @ arm.pose.bones[MAP[n]].matrix)
            pose[n] = Matrix.Translation(m.translation * scale) @ (m.to_quaternion() @ base[n]).to_matrix().to_4x4()
        poses.append(pose)
    remove(objs)
    # Turn the run-up so the player travels along -y, like every other clip.
    travel = poses[before]["Bip01 Pelvis"].translation - poses[0]["Bip01 Pelvis"].translation
    turn = Vector((travel.x, travel.y, 0)).rotation_difference(Vector((0, -1, 0))).to_matrix().to_4x4()
    poses = [{n: turn @ m for n, m in p.items()} for p in poses]
    at = poses[before]["Bip01 Pelvis"].translation.copy()
    path = [p["Bip01 Pelvis"].translation - at for p in poses]
    print("PATH", name, [(round(v.x, 2), round(v.y, 2)) for v in path])
    for p, v in zip(poses, path):
        for m in p.values():
            m.translation = m.translation - Vector((at.x + v.x, at.y + v.y, 0))
    write_action(name, poses, f"contact={before / FPS:.3f}")


retarget_kick("kick", "10_03", 140, 15, 20)
retarget_kick("pass", "10_01", 600, 12, 18)


# ---- The goalkeeper's dive: posed from captured frames, thrown sideways along an arc ----
def grab(clip, frame):
    """Parent-relative rotations of one frame of a clip already on the rig, plus the pelvis position."""
    action = bpy.data.actions[clip]
    rig.animation_data.action = action
    for t in rig.animation_data.nla_tracks:
        t.mute = True
    scene.frame_set(frame)
    out = world_pose(rig, [short(n) for n in BONES])
    rig.animation_data.action = None
    return {n: out[short(n)] for n in BONES}


def blend(a, b, amount, legs=None):
    """Blends two world poses bone by bone through their parent-relative rotations."""
    out = {}
    for n in BONES:
        k = amount
        p = PARENT[n]
        if p:
            qa = a[p].to_quaternion().inverted() @ a[n].to_quaternion()
            qb = b[p].to_quaternion().inverted() @ b[n].to_quaternion()
            if legs and any(x in n for x in ("Thigh", "Calf", "Foot")):
                qa = qb = legs[p].to_quaternion().inverted() @ legs[n].to_quaternion()
            offset = (REST[p].inverted() @ REST[n]).translation
            q = out[p].to_quaternion() @ qa.slerp(qb, k)
            out[n] = Matrix.Translation(out[p] @ offset) @ q.to_matrix().to_4x4()
        else:
            q = a[n].to_quaternion().slerp(b[n].to_quaternion(), k)
            out[n] = Matrix.Translation(a[n].translation.lerp(b[n].translation, k)) @ q.to_matrix().to_4x4()
    return out


def dive():
    crouch, reach, legs = grab("stop", 14), grab("cheerB", 100), grab("sprint", 4)
    centre = crouch["Bip01 Pelvis"].translation.copy()
    for m in crouch.values():
        m.translation -= Vector((centre.x, centre.y, 0))
    smooth = lambda x: (lambda c: c * c * (3 - 2 * c))(max(0.0, min(1.0, x)))
    poses = []
    for f in range(46):
        t = f / FPS
        stretch, roll = smooth((t - 0.1) / 0.3), smooth((t - 0.12) / 0.45)
        pose = blend(crouch, reach, stretch)
        if 0.15 < t:
            pose = blend(pose, blend(pose, pose, 0, legs), 0.55 * smooth((t - 0.15) / 0.3))
        x = 2.5 * smooth((t - 0.12) / 0.75)
        if t < 0.12:
            z = -0.1 * t / 0.12
        else:
            k = min(1.0, (t - 0.12) / 0.68)
            z = -0.1 + 4 * 0.55 * k * (1 - k) - 0.62 * smooth(k * 1.05)
        pelvis = pose["Bip01 Pelvis"].translation.copy()
        # Falls towards the keeper's left (+x), chest kept to the front.
        turn = Matrix.Translation(Vector((x, 0, z)) + pelvis) @ Matrix.Rotation(math.radians(84) * roll, 4, "Y") @ Matrix.Translation(-pelvis)
        poses.append({n: turn @ m for n, m in pose.items()})
    write_action("dive", poses, "contact=0.55")


dive()

bpy.ops.object.select_all(action="SELECT")
if __name__ == "__main__":
    bpy.ops.wm.save_as_mainfile(filepath=OUT.replace(".glb", ".blend"))
    # The seated and clapping clips only pose the crowd (build_crowd.py).
    for clip in ("sit", "clap"):
        rig.animation_data.nla_tracks.remove(rig.animation_data.nla_tracks[clip])
    for t in rig.animation_data.nla_tracks:
        t.mute = False
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", export_animation_mode="NLA_TRACKS", export_yup=True, export_skins=True,
        export_materials="PLACEHOLDER", export_force_sampling=True, export_optimize_animation_size=False,
        export_normals=True, export_tangents=False, export_def_bones=False, export_extras=True,
    )
