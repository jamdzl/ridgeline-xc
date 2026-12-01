# Horse sculpt (work in progress)

A higher-fidelity horse built outside the game, to replace the in-browser SDF horse.

- `anatomy5.py` — current shape: side profile measured from a reference model silhouette (`ORTHO_P` overlay), head back in the main loft, forelegs re-set
- `anatomy4.py` — experiment (separate head loft; abandoned): head as its own loft along its own axis (poll to muzzle), deeper jaw and cheek, groove behind the jaw
- `anatomy3.py` — previous pass (proportions checked against a side-on reference photo with `ORTHO=1` + `overlay.py`)
- `anatomy2.py` — previous pass: trunk/neck/head lofted from side and top silhouette profiles,
  legs lofted along their height, then bones, tendons and muscle masses added with per-part blends.
  Coordinates and joint positions match the game's rig.
- `anatomy.py` — primitive helpers (oriented ellipsoids, tapered capsules, smooth union) and pass 1.
- `render.py` — meshes the field (marching cubes) and renders clay views in Blender (Cycles, CPU).
- `go.sh v7` — build + render + side-by-side with the v0 baseline.
- `field.mjs` — samples the game's current SDF horse (the v0 baseline) via the dev server.

Needs: `pip install bpy scikit-image scipy pillow` (Blender as a Python module).

Next: refine (ears, lips/chin, chest, muscle definition), then bake to a ~25k-triangle game mesh with
normal/AO maps, export glTF with the game's skeleton, breeds as shape variants, and load it in the game.
