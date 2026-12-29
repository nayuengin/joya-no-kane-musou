import { gzipSync } from "node:zlib";
import { bellGeometry, bellOutlineGeometry, lanternGeometry } from "./src/models.js";
import { templeModels } from "./src/bonsho.js";
import { cp, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await cp("public", "dist", { recursive: true });
await cp("node_modules/three/LICENSE", "dist/three-LICENSE.txt");
const options = { outdir: "dist", format: "esm", bundle: true, minify: true, target: "es2022" };
await build({ ...options, entryPoints: { game: "src/main.js", scenery: "src/scenery.js" } });
// The worker only needs the maths of three.js; its source files shake out better than the prebuilt core.
await build({ ...options, entryPoints: { forge: "src/forge.js" }, alias: { three: "three/src/Three.Core.js" } });
await cp("hero.jpg", "dist/hero.jpg");

// The scenery is identical for every game. Bake the indexed meshes once, without quantizing them.
const meshes = { ...templeModels(), lantern: lanternGeometry() };
for (const kind of ["circle", "line", "fan", "donut", "shrine"]) {
  meshes[kind] = bellGeometry(kind);
  if (kind !== "shrine") meshes[kind + "Outline"] = bellOutlineGeometry(kind);
}
const layout = {}, chunks = [];
for (const [key, { index, attributes: a }] of Object.entries(meshes)) {
  const indices = Uint32Array.from(index.array);
  layout[key] = [indices.length, a.position.array.length];
  for (const array of [indices, a.position.array, a.normal.array, a.color.array]) {
    chunks.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
  }
}
const header = JSON.stringify(layout);
await writeFile("dist/scenery.bin", gzipSync(Buffer.concat([Buffer.from(header.padEnd(Math.ceil((header.length+1)/4)*4-1) + "\n"), ...chunks])));
