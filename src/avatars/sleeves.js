import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Matrix4, Vector3 } from "three";
import { ease } from "../sculpt.js";

// Keep the cloth on the forearm side of the staff. Work in staff space, after skinning,
// then send only the displaced sleeve ranges back to the GPU in bind space.
const directions = Array.from({ length: 32 }, (_, j) => new Vector3(Math.cos(j * Math.PI / 16), Math.sin(j * Math.PI / 16), 0));

export function fitSleeves(rig, mesh) {
  const base = mesh.geometry, { position, skinWeight, skinIndex } = base.attributes;
  const cloth = new BufferAttribute(position.array.slice(), 3).setUsage(DynamicDrawUsage);
  const geometry = mesh.geometry = new BufferGeometry().setIndex(base.index);
  geometry.attributes = { ...base.attributes, position: cloth };
  geometry.boundingSphere = base.boundingSphere;
  geometry.userData = base.userData;
  const inv = new Matrix4(), skin = new Matrix4(), point = new Vector3(), normal = new Vector3();
  const transforms = rig.bones.map(() => new Matrix4());
  const local = new Matrix4(), outward = new Vector3();
  const indices = base.index.array;
  const bands = base.userData.sleeves.map(({ start, end, first, last }, arm) => {
    const vertices = Array.from({ length: end - start }, () => new Vector3());
    let changed = false;
    return fold => {
      const reset = changed;
      if (changed) {
        cloth.array.set(position.array.subarray(start * 3, end * 3), start * 3);
        changed = false;
      }
      for (let i = start; i < end; i++) {
        const v = vertices[i - start].setScalar(0);
        for (let j = i * 4; j < i * 4 + 4 && skinWeight.array[j]; j++) {
          point.fromBufferAttribute(position, i).applyMatrix4(transforms[skinIndex.array[j]]);
          v.addScaledVector(point, skinWeight.array[j]);
        }
      }
      for (let j = first; j < last; j += 3) {
        const a = vertices[indices[j] - start], b = vertices[indices[j + 1] - start], c = vertices[indices[j + 2] - start];
        if (Math.max(a.z,b.z,c.z) < -.764 || Math.min(a.z,b.z,c.z) > .735) continue;
        if (Math.min(a.x,b.x,c.x) > .025 || Math.max(a.x,b.x,c.x) < -.025 ||
            Math.min(a.y,b.y,c.y) > .025 || Math.max(a.y,b.y,c.y) < -.025) continue;
        if (near(a, b, c)) { changed = true; break; }
      }
      const nearStaff = changed;
      if (!nearStaff && !(arm && fold)) return reset;
      // Choose the supporting plane requiring the least cloth displacement.
      let best = -Infinity;
      if (nearStaff) for (const axis of directions) {
        let d = Infinity;
        for (const v of vertices) {
          if (v.z < -.85 || v.z > .82) continue;
          d = Math.min(d, axis.dot(v));
          if (d <= best) break;
        }
        if (d > best) { best = d; normal.copy(axis); }
      }
      for (let i = start; i < end; i++) {
        const v = vertices[i - start];
        // When the left hand rests on the right cuff, drape the bag over the sash.
        if (arm && fold) {
          point.copy(v).applyMatrix4(local);
          const hem = .226 - 1.15 * point.x ** 2 - .43 * (Math.max(.88, point.y) - .92);
          const lift = (hem - point.z) * fold * (1 - ease(point.y, 1.10, 1.17));
          if (lift > 0) v.addScaledVector(outward, lift);
          else if (!nearStaff) continue;
        }
        const depth = nearStaff ? Math.max(0, .0231 - normal.dot(v)) : 0;
        const push = depth * (1 - ease(Math.max(-.764 - v.z, v.z - .735), .12, .26));
        if (!push && !(arm && fold)) continue;
        changed = true;
        const m = skin.elements;
        m.fill(0);
        for (let j = i * 4; j < i * 4 + 4 && skinWeight.array[j]; j++) {
          const x = transforms[skinIndex.array[j]].elements;
          for (let n = 0; n < 16; n++) m[n] += x[n] * skinWeight.array[j];
        }
        point.copy(v).addScaledVector(normal, push).applyMatrix4(skin.invert());
        cloth.setXYZ(i, point.x, point.y, point.z);
      }
      return true;
    };
  });
  return fold => {
    rig.root.updateMatrixWorld(true);
    inv.copy(rig.blade.matrixWorld).invert();
    for (let i = 0; i < transforms.length; i++) {
      transforms[i].multiplyMatrices(inv, rig.bones[i].matrixWorld).multiply(rig.frame.boneInverses[i]);
    }
    if (fold) {
      local.copy(inv).multiply(rig.root.matrixWorld);
      outward.setFromMatrixColumn(local, 2);
      local.invert();
    }
    let dirty = false;
    for (const band of bands) if (band(fold)) dirty = true;
    if (!dirty) return;
    cloth.clearUpdateRanges();
    for (const { start, end } of base.userData.sleeves) cloth.addUpdateRange(start * 3, (end - start) * 3);
    cloth.needsUpdate = true;
  };
}

function edge(a, b) {
  const x = b.x - a.x, y = b.y - a.y;
  const t = Math.max(0, Math.min(1, -(a.x*x + a.y*y) / (x*x + y*y || 1)));
  return (a.x + t*x)**2 + (a.y + t*y)**2 < .025**2;
}

function near(a, b, c) {
  const ab = a.x*b.y - a.y*b.x, bc = b.x*c.y - b.y*c.x, ca = c.x*a.y - c.y*a.x;
  return Math.min(ab, bc, ca) > 0 || Math.max(ab, bc, ca) < 0 || edge(a,b) || edge(b,c) || edge(c,a);
}
