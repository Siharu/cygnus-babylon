import { SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

/**
 * Loads a GLB model, normalizes scale to targetHeight, and grounds bottom flush at y = 0.
 */
export async function loadNormalizedGLB(scene, url, opts = {}) {
  const targetHeight = opts.targetHeight ?? 2.2;
  const shadowGen = opts.shadowGen || null;
  const yawOffset = opts.yawOffset ?? 0;

  const lastSlash = url.lastIndexOf('/');
  const rootUrl = url.slice(0, lastSlash + 1);
  const fileName = url.slice(lastSlash + 1);

  const result = await SceneLoader.ImportMeshAsync('', rootUrl, fileName, scene);
  const wrapper = new TransformNode(opts.name || `glb_${fileName}`, scene);
  const inner = new TransformNode(`${wrapper.name}_inner`, scene);
  inner.parent = wrapper;

  result.meshes.forEach((m) => {
    if (!m.parent) m.parent = inner;
    m.isPickable = false;
    m.renderingGroupId = opts.renderingGroupId ?? 2;
    if (m.getTotalVertices() > 0) {
      m.receiveShadows = opts.receiveShadows !== false;
      if (shadowGen) shadowGen.addShadowCaster(m, false);
    }
  });

  if (yawOffset) {
    inner.rotation.y = yawOffset;
  }

  // Compute combined world bounding box
  wrapper.computeWorldMatrix(true);
  inner.computeWorldMatrix(true);
  let min = new Vector3(Infinity, Infinity, Infinity);
  let max = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const m of result.meshes) {
    if (m.getTotalVertices() === 0) continue;
    m.computeWorldMatrix(true);
    const bi = m.getBoundingInfo().boundingBox;
    min = Vector3.Minimize(min, bi.minimumWorld);
    max = Vector3.Maximize(max, bi.maximumWorld);
  }

  const rawHeight = Math.max(0.01, max.y - min.y);
  const scale = targetHeight / rawHeight;
  inner.scaling.setAll(scale);

  // Recompute to flush-ground bottom at y = 0 and center XZ
  wrapper.computeWorldMatrix(true);
  inner.computeWorldMatrix(true);
  let min2 = new Vector3(Infinity, Infinity, Infinity);
  let max2 = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const m of result.meshes) {
    if (m.getTotalVertices() === 0) continue;
    m.computeWorldMatrix(true);
    const bi = m.getBoundingInfo().boundingBox;
    min2 = Vector3.Minimize(min2, bi.minimumWorld);
    max2 = Vector3.Maximize(max2, bi.maximumWorld);
  }

  const cx = (min2.x + max2.x) * 0.5;
  const cz = (min2.z + max2.z) * 0.5;
  inner.position.set(-cx, -min2.y + (opts.yOffset ?? 0), -cz);

  if (opts.parent) wrapper.parent = opts.parent;

  const animationGroups = result.animationGroups || [];
  let activeGroup = null;

  function playClip(preferredNames, loop = true, speed = 1.0) {
    if (!animationGroups.length) return null;
    const list = Array.isArray(preferredNames) ? preferredNames : [preferredNames];
    let found = null;
    for (const want of list) {
      const lw = want.toLowerCase();
      found = animationGroups.find((g) => g.name.toLowerCase() === lw)
        || animationGroups.find((g) => g.name.toLowerCase().includes(lw));
      if (found) break;
    }
    if (!found) found = animationGroups[0];
    if (activeGroup === found && found.isPlaying) {
      found.speedRatio = speed;
      return found;
    }
    animationGroups.forEach((g) => g.stop());
    found.reset();
    found.speedRatio = speed;
    found.start(loop);
    activeGroup = found;
    return found;
  }

  if (animationGroups.length) {
    playClip(['idle', 'Idle'], true, 1.0);
  }

  return {
    root: wrapper,
    inner,
    meshes: result.meshes,
    animationGroups,
    playClip,
    dispose() {
      animationGroups.forEach((g) => g.dispose());
      if (shadowGen) {
        result.meshes.forEach((m) => shadowGen.removeShadowCaster(m));
      }
      wrapper.dispose(false, true);
    },
  };
}
