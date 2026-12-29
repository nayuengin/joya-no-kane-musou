// Generate the mesh and unpack the paint off the main thread. Transfer the backing stores once.
import { forge, gearOf } from "./avatars/forge.js";

async function pixels(key) {
  const response = await fetch(`/avatars/${key}.webp`);
  if (!response.ok) throw Error(response.statusText);
  const bitmap = await createImageBitmap(await response.blob());
  const { width, height } = bitmap;
  const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  // Send the typed array itself. Structured cloning ImageData copies its pixels even with a transfer list.
  const { data } = ctx.getImageData(0, 0, width, height);
  return { width, height, data };
}

onmessage = async ({ data: heroId }) => {
  const keys = [heroId, gearOf(heroId)];
  const paint = keys.map(key => pixels(key).catch(() => null));
  try {
    for (const [i, key] of keys.entries()) {
      const g = forge(key), image = await paint[i];
      g.computeBoundingSphere();
      const attributes = Object.entries(g.attributes).map(([name, { array, itemSize }]) => [name, array, itemSize]);
      const transfer = [...attributes.map(([, array]) => array.buffer), g.index.array.buffer];
      if (image) transfer.push(image.data.buffer);
      postMessage({ heroId, key, attributes, userData: g.userData, sphere: g.boundingSphere, index: g.index.array, image }, transfer);
    }
  } catch (error) {
    // Preserve the main-thread fallback if an asynchronous build fails.
    postMessage({ failure: error.message });
  }
};
