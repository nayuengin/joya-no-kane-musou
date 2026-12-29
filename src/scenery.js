import { paintEffects } from "./paint.js";

async function unpack() {
  const response = await fetch("/scenery.bin");
  if (!response.ok) throw Error(response.statusText);
  const data = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const header = new Uint8Array(data);
  let offset = header.indexOf(10) + 1;
  const layout = JSON.parse(new TextDecoder().decode(header.subarray(0, offset)));
  const take = (Type, length) => {
    const array = new Type(data, offset, length);
    offset += array.byteLength;
    return array;
  };
  const models = {};
  for (const [key, [n, m]] of Object.entries(layout)) {
    models[key] = [take(Uint32Array, n), take(Float32Array, m), take(Float32Array, m), take(Float32Array, m)];
  }
  return { models, data };
}

async function bitmap(name) {
  const response = await fetch("/" + name + ".webp");
  if (!response.ok) throw Error(response.statusText);
  const image = await createImageBitmap(await response.blob(), { imageOrientation: "flipY" });
  const canvas = new OffscreenCanvas(image.width, image.height);
  canvas.getContext("2d", { willReadFrequently: true }).drawImage(image, 0, 0);
  image.close();
  return canvas;
}

async function sky(name) {
  try {
    return await bitmap(name);
  } catch (error) {
    console.warn("Sky unavailable", name, error.message);
    const canvas = new OffscreenCanvas(2, 2);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#101a44";
    ctx.fillRect(0, 0, 2, 2);
    return canvas;
  }
}

async function prepare() {
  const photos = ["courtyard", "mist", "valley", "hall"];
  const loading = Promise.all([unpack(), bitmap("courtyard"), bitmap("mist"), sky("valley"), sky("hall")]);
  const art = paintEffects();
  const [{ models, data }, ...images] = await loading;
  const transfer = [data];
  photos.forEach((key, i) => { art[key] = images[i]; });
  for (const [key, canvas] of Object.entries(art)) {
    const { width, height } = canvas;
    const pixels = new Uint8Array(canvas.getContext("2d").getImageData(0, 0, width, height).data.buffer);
    art[key] = { data: pixels, width, height, flipY: !photos.includes(key) };
    transfer.push(pixels.buffer);
  }
  postMessage({ models, art }, transfer);
}
prepare().catch(error => postMessage({ failure: error.message }));
