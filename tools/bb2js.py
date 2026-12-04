import json, io, os

SRC = r"C:\Users\admin\Downloads\街头.bbmodel"
DST = r"c:\Users\admin\Downloads\MinewaysMobile\官网\assets\street.js"

with io.open(SRC, "r", encoding="utf-8") as f:
    m = json.load(f)

# 只保留渲染需要的字段，砍掉编辑器状态，体积能小一大截
KEEP_EL = ("name", "from", "to", "origin", "rotation", "faces", "uuid", "type")
cubes = {}
skipped = 0
for e in m.get("elements", []):
    if e.get("type") != "cube":
        continue
    # 不导出 / 隐藏的方块不进模型
    if e.get("export") is False or e.get("visibility") is False:
        skipped += 1
        continue
    faces = {}
    for k, v in (e.get("faces") or {}).items():
        if not v:
            continue
        faces[k] = {"uv": v.get("uv"), "texture": v.get("texture"), "rotation": v.get("rotation")}
    cubes[e["uuid"]] = {
        "n": e.get("name", ""),
        "f": e.get("from"), "t": e.get("to"),
        "o": e.get("origin", [0, 0, 0]),
        "r": e.get("rotation"),
        "fa": faces,
    }

groups = {}
for g in m.get("groups", []):
    groups[g["uuid"]] = {"n": g.get("name", ""), "o": g.get("origin", [0, 0, 0]), "r": g.get("rotation")}


def walk(nodes, out, depth=0):
    for nd in nodes:
        if isinstance(nd, str):
            out.append({"c": nd})
        else:
            gid = nd.get("uuid")
            g = groups.get(gid, {})
            node = {
                "g": g.get("n", ""),
                "o": nd.get("origin") or g.get("o") or [0, 0, 0],
                "r": nd.get("rotation") or g.get("r"),
                "ch": [],
            }
            walk(nd.get("children", []), node["ch"], depth + 1)
            out.append(node)


tree = []
walk(m.get("outliner", []), tree)

texs = []
for i, t in enumerate(m.get("textures", [])):
    src = t.get("source") or ""
    if not src:
        continue
    # 注意：bbmodel 里 faces[].texture 引用的是 textures 数组的「下标」，不是 id
    texs.append({
        "i": i,
        "id": t.get("id"),
        "n": t.get("name", ""),
        "w": t.get("uv_width") or t.get("width") or 16,
        "h": t.get("uv_height") or t.get("height") or 16,
        "src": src,
    })

# 包围盒（世界坐标未算层级旋转，足够用来定相机）
xs, ys, zs = [], [], []
for c in cubes.values():
    for p in (c["f"], c["t"]):
        xs.append(p[0]); ys.append(p[1]); zs.append(p[2])

data = {
    "name": m.get("name", "street"),
    "res": m.get("resolution", {"width": 16, "height": 16}),
    "box": [min(xs), min(ys), min(zs), max(xs), max(ys), max(zs)],
    "tex": texs,
    "cubes": cubes,
    "tree": tree,
}

with io.open(DST, "w", encoding="utf-8") as f:
    f.write("window.MW_STREET=")
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

print("cubes=%d groups=%d textures=%d skipped=%d" % (len(cubes), len(groups), len(texs), skipped))
print("bbox=%s" % (data["box"],))
print("out=%d bytes" % os.path.getsize(DST))
