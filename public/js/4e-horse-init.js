// Ridgeline Cross-Country — Horse setup: the player and ghost horses, and rebuilding them when the breed changes.
// Scripts load in order (1-…8) and share one scope; see README.
let horse = buildHorse(false);
paintHorse(horse, cfg);
scene.add(horse.root);
let ghost = buildHorse(true);
ghost.root.visible = false;
scene.add(ghost.root);
function disposeRig(r) {
  r.root.traverse(o => {
    if (
      o.geometry &&
      o.geometry !== HGEO &&
      o.geometry !== bladeGeo &&
      o.geometry !== hairGeo &&
      o.geometry !== strandGeo &&
      o.geometry !== waveBladeGeo &&
      o.geometry !== waveHairGeo
    )
      o.geometry.dispose();
    if (o.material && o.material.dispose) o.material.dispose();
  });
  scene.remove(r.root);
}
// rebuild both rigs in a new breed's shape (about a second); keep pose/position
function rebuildHorse() {
  const p = horse.root.position.clone(),
    r = horse.root.rotation.y,
    gv = ghost.root.visible,
    tag = ghostTag;
  disposeRig(horse);
  ghost.root.remove(tag);
  disposeRig(ghost);
  shapeHorse();
  horse = buildHorse(false);
  paintHorse(horse, cfg);
  horse.root.position.copy(p);
  horse.root.rotation.y = r;
  scene.add(horse.root);
  ghost = buildHorse(true);
  ghost.root.visible = gv;
  ghost.root.add(tag);
  scene.add(ghost.root);
}
