import { cp, rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await cp("public", "dist", { recursive: true });
await cp("node_modules/three/LICENSE", "dist/three-LICENSE.txt");
const options = { outdir: "dist", format: "esm", bundle: true, minify: true, target: "es2022" };
await build({ ...options, entryPoints: { game: "src/main.js" } });
// The worker only needs the maths of three.js; its source files shake out better than the prebuilt core.
await build({ ...options, entryPoints: { forge: "src/forge.js" }, alias: { three: "three/src/Three.Core.js" } });
await cp("hero.jpg", "dist/hero.jpg");
