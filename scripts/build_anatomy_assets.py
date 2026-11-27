"""
VedaShield AI — Unified Z-Anatomy + BodyParts3D Master Asset Pipeline
Exports ALL anatomical systems in a single unified meter coordinate frame (Z-Anatomy Y: 0.05..1.70m, Z_center: ~0.01m).
Excludes CC-BY-NC Z-Anatomy Kidney/Inner Ear; aligns BodyParts3D Kidneys & External Body to Z-Anatomy skeleton.
"""

import os
import json
import bpy
from mathutils import Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ASSETS_ROOT = os.path.abspath(os.path.join(REPO_ROOT, "..", "Models-of-human-anatomy"))
Z_ANATOMY_BLEND = os.path.join(ASSETS_ROOT, "Z-Anatomy", "Z-Anatomy", "Startup.blend")
BP3D_DIR = os.path.join(ASSETS_ROOT, "isa_BP3D_4.0_obj_99")
OUT_DIR = os.path.join(REPO_ROOT, "public", "models", "atlas")
REGISTRY_PATH = os.path.join(REPO_ROOT, "src", "data", "assetRegistry.json")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(os.path.dirname(REGISTRY_PATH), exist_ok=True)

SYSTEM_PBR = {
    "heart": (0.65, 0.10, 0.11, 1.0, 0.26),
    "lungs": (0.80, 0.44, 0.46, 1.0, 0.34),
    "liver": (0.44, 0.14, 0.09, 1.0, 0.24),
    "stomach": (0.76, 0.34, 0.24, 1.0, 0.28),
    "pancreas": (0.84, 0.62, 0.22, 1.0, 0.32),
    "intestines": (0.78, 0.48, 0.40, 1.0, 0.32),
    "brain": (0.82, 0.64, 0.66, 1.0, 0.30),
    "kidneys": (0.40, 0.11, 0.12, 1.0, 0.26),
    "skeleton": (0.88, 0.84, 0.74, 1.0, 0.45),
    "vascular": (0.72, 0.08, 0.10, 1.0, 0.25),
    "body": (0.76, 0.64, 0.58, 0.18, 0.35),
}


def ensure_material(name: str, rgba, roughness: float):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
    return mat


def prepare_mesh_fast(obj, mat):
    if obj.data and hasattr(obj.data, "polygons"):
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def compute_world_bounds(objs):
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            mins.x = min(mins.x, wc.x)
            mins.y = min(mins.y, wc.y)
            mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x)
            maxs.y = max(maxs.y, wc.y)
            maxs.z = max(maxs.z, wc.z)
    return {
        "min": [round(mins.x, 4), round(mins.z, 4), round(-maxs.y, 4)],
        "max": [round(maxs.x, 4), round(maxs.z, 4), round(-mins.y, 4)],
        "center": [
            round((mins.x + maxs.x) / 2, 4),
            round((mins.z + maxs.z) / 2, 4),
            round(-(mins.y + maxs.y) / 2, 4),
        ],
    }


def export_group(group_id: str, objs, lods=(("lod2", 0.22), ("lod0", 1.0))):
    if not objs:
        return {}, {}, 0
    lod_paths, tri_counts = {}, {}
    for lod_key, ratio in lods:
        bpy.ops.object.select_all(action="DESELECT")
        clones = []
        total_tris = 0
        for src in objs:
            if src.type != "MESH" or len(src.data.polygons) == 0:
                continue
            c = src.copy()
            c.data = src.data.copy()
            bpy.context.scene.collection.objects.link(c)
            if ratio < 0.99 and len(c.data.polygons) > 150:
                mod = c.modifiers.new(name="Decimate", type="DECIMATE")
                mod.ratio = ratio
                mod.use_collapse_triangulate = True
                bpy.context.view_layer.objects.active = c
                bpy.ops.object.modifier_apply(modifier=mod.name)
            total_tris += len(c.data.polygons)
            clones.append(c)
        for c in clones:
            c.select_set(True)
        out_file = f"{group_id}_{lod_key}.glb"
        out_path = os.path.join(OUT_DIR, out_file)
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            use_selection=True,
            export_format="GLB",
            export_yup=True,
            export_normals=True,
            export_texcoords=True,
            export_materials="EXPORT",
            export_apply=True,
        )
        for c in clones:
            bpy.data.objects.remove(c, do_unlink=True)
        lod_paths[lod_key] = f"/models/atlas/{out_file}"
        tri_counts[lod_key] = total_tris
        print(f"  [+] {out_file}: {len(objs)} meshes, {total_tris} tris")
    return lod_paths, tri_counts, len(objs)


def collect_z_meshes(keywords, exclude_keywords=None, collection_names=None):
    exclude_keywords = exclude_keywords or []
    matches, pool, seen = [], [], set()
    for cname in (collection_names or []):
        col = bpy.data.collections.get(cname)
        if col:
            pool.extend([o for o in col.all_objects if o.type == "MESH"])
    for o in pool:
        if o.name in seen or len(o.data.polygons) == 0:
            continue
        lname = o.name.lower()
        if any(k in lname for k in keywords) and not any(ex in lname for ex in exclude_keywords):
            seen.add(o.name)
            matches.append(o)
    return matches


def import_bp3d_aligned(filename: str, target_name: str, mat, offset_vec):
    path = os.path.join(BP3D_DIR, filename)
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=path, up_axis="Z", forward_axis="Y")
    imported = [o for o in (set(bpy.data.objects) - before) if o.type == "MESH"]
    if not imported:
        return None
    obj = imported[0]
    obj.name = target_name
    obj.scale = (0.001, 0.001, 0.001)
    obj.location = offset_vec
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    prepare_mesh_fast(obj, mat)
    return obj


def main():
    print("=== Unified Z-Anatomy Master Export ===")
    bpy.ops.wm.open_mainfile(filepath=Z_ANATOMY_BLEND)
    registry = []

    specs = [
        ("heart", "Heart & Cardiac Chambers", "हृदय", "FMA7274", "cardiovascular", "midline",
         ["heart", "ventricle", "atrium", "myocardium", "pericardium", "coronary", "aortic valve", "mitral", "tricuspid", "pulmonary valve"],
         [".j", ".g", "reference"], ["5: Cardiovascular system", "8: Visceral systems"], (("lod2", 0.25), ("lod0", 1.0))),
        ("lungs", "Lungs & Tracheobronchial Tree", "फेफड़े", "FMA7333", "respiratory", "bilateral",
         ["lung", "lobe of", "bronch", "trachea"],
         [".j", ".g", "artery", "vein", "lymph", "nerve", "plexus"], ["8: Visceral systems"], (("lod2", 0.28), ("lod0", 1.0))),
        ("liver", "Liver & Gallbladder", "यकृत", "FMA7197", "digestive", "right",
         ["liver", "hepatic lobe", "gallbladder", "cystic duct", "bile duct"],
         [".j", ".g", "artery", "vein", "lymph", "nerve", "ligament"], ["8: Visceral systems"], (("lod2", 0.35), ("lod0", 1.0))),
        ("stomach", "Stomach & Esophagus", "पेट (आमाशय)", "FMA7148", "digestive", "left",
         ["stomach", "fundus of stomach", "pylor", "cardia", "esophagus", "oesophagus"],
         [".j", ".g", "artery", "vein", "lymph", "nerve", "profile"], ["8: Visceral systems"], (("lod2", 0.35), ("lod0", 1.0))),
        ("pancreas", "Pancreas & Duodenum", "अग्न्याशय", "FMA7198", "endocrine", "midline",
         ["pancrea", "duodenum"],
         [".j", ".g", "artery", "vein", "lymph", "nerve"], ["8: Visceral systems"], (("lod2", 0.35), ("lod0", 1.0))),
        ("intestines", "Small & Large Intestines", "आंतें", "FMA7206", "digestive", "midline",
         ["jejunum", "ileum", "colon", "cecum", "rectum", "appendix", "intestin"],
         [".j", ".g", "artery", "vein", "lymph", "nerve"], ["8: Visceral systems"], (("lod2", 0.30), ("lod0", 1.0))),
        ("brain", "Brain & Brainstem", "मस्तिष्क", "FMA50801", "nervous", "midline",
         ["cerebr", "frontal lobe", "parietal lobe", "temporal lobe", "occipital lobe", "cerebell", "brainstem", "pons", "medulla", "thalam", "hippocamp", "corpus callosum"],
         [".j", ".g", "artery", "vein", "sinus", "nerve", "ventricle of heart"], ["7: Nervous system & Sense organs"], (("lod2", 0.25), ("lod0", 1.0))),
        ("vascular", "Cardiovascular Vessels", "रक्त वाहिकाएं", "FMA3710", "cardiovascular", "bilateral",
         ["aorta", "vena cava", "carotid", "jugular", "subclavian", "iliac", "femoral artery", "femoral vein", "pulmonary artery", "pulmonary vein"],
         [".j", ".g", "valve", "nerve"], ["5: Cardiovascular system"], (("lod2", 0.35),)),
        ("skeleton", "Human Skeletal System", "कंकाल तंत्र", "FMA23881", "skeletal", "bilateral",
         ["skull", "frontal", "parietal", "occipital", "temporal", "mandible", "maxilla",
          "rib", "sternum", "clavicle", "scapula", "vertebra", "sacrum", "ilium", "ischium", "pubis",
          "humerus", "radius", "ulna", "femur", "tibia", "fibula", "patella"],
         [".j", ".g", "foramen", "fossa", "sinus", "line", "crest", "canal", "groove"], ["1: Skeletal system"], (("lod2", 0.20),)),
    ]

    for sid, name_en, name_hi, fma, sys_name, lat, kws, ex_kws, cols, lods in specs:
        rgba = SYSTEM_PBR[sid]
        mat = ensure_material(f"VS_{sid}_PBR", rgba[:4], rgba[4])
        objs = collect_z_meshes(kws, ex_kws, cols)
        for o in objs:
            prepare_mesh_fast(o, mat)
        bounds = compute_world_bounds(objs) if objs else None
        lod_paths, tri_counts, mcount = export_group(sid, objs, lods=lods)
        registry.append({
            "id": sid, "nameEn": name_en, "nameHi": name_hi, "fmaId": fma,
            "system": sys_name, "laterality": lat, "source": "Z-Anatomy", "license": "CC-BY-SA 4.0",
            "boundingBox": bounds, "lodPaths": lod_paths, "triangleCounts": tri_counts,
            "meshCount": mcount, "verificationStatus": "verified_unified_z_anatomy",
        })

    # Align BodyParts3D Body & Kidneys precisely to Z-Anatomy skeleton center (Y_top ~ 1.705, Z_center ~ 0.009)
    bp3d_offset = (0.0, 0.092, 0.064)

    k_mat = ensure_material("VS_kidneys_PBR", SYSTEM_PBR["kidneys"][:4], SYSTEM_PBR["kidneys"][4])
    kl = import_bp3d_aligned("FJ3145.obj", "Left_Kidney_FMA7205", k_mat, bp3d_offset)
    kr = import_bp3d_aligned("FJ3147.obj", "Right_Kidney_FMA7204", k_mat, bp3d_offset)
    k_objs = [o for o in (kl, kr) if o]
    k_lods, k_tris, k_cnt = export_group("kidneys", k_objs, lods=(("lod2", 0.25), ("lod0", 1.0)))
    registry.append({
        "id": "kidneys", "nameEn": "Left & Right Kidneys", "nameHi": "गुर्दे (किडनी)", "fmaId": "FMA7204-7205",
        "system": "urinary", "laterality": "bilateral", "source": "BodyParts3D", "license": "CC-BY-SA 2.1 JP",
        "boundingBox": compute_world_bounds(k_objs), "lodPaths": k_lods, "triangleCounts": k_tris,
        "meshCount": k_cnt, "verificationStatus": "verified_aligned_bp3d",
    })

    b_mat = ensure_material("VS_body_PBR", SYSTEM_PBR["body"][:4], SYSTEM_PBR["body"][4])
    b_obj = import_bp3d_aligned("FJ2810.obj", "External_Body_FMA7163", b_mat, bp3d_offset)
    b_objs = [b_obj] if b_obj else []
    b_lods, b_tris, b_cnt = export_group("body", b_objs, lods=(("lod2", 0.18),))
    registry.append({
        "id": "body", "nameEn": "External Body Integument", "nameHi": "बाहरी शरीर", "fmaId": "FMA7163",
        "system": "integumentary", "laterality": "midline", "source": "BodyParts3D", "license": "CC-BY-SA 2.1 JP",
        "boundingBox": compute_world_bounds(b_objs), "lodPaths": b_lods, "triangleCounts": b_tris,
        "meshCount": b_cnt, "verificationStatus": "verified_aligned_bp3d",
    })

    with open(REGISTRY_PATH, "w", encoding="utf-8") as f:
        json.dump({"version": "2.0.0-unified-atlas", "assets": registry}, f, indent=2)
    print(f"=== Unified Registry Written ({len(registry)} systems) ===")


if __name__ == "__main__":
    main()
