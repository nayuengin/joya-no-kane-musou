import { cp, rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await cp("public", "dist", { recursive: true });
await cp("node_modules/three/LICENSE", "dist/three-LICENSE.txt");
await build({
  entryPoints: ["src/main.js"], outfile: "dist/game.js",
  format: "esm", bundle: true, minify: true, target: "es2022",
});
await cp("hero.jpg", "dist/hero.jpg");
