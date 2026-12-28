// Worker entry: builds one figure and its gear per message and hands their arrays over without copying.
import { forge, gearOf } from "./avatars/forge.js";

onmessage = ({ data: heroId }) => {
  for (const key of [heroId, gearOf(heroId)]) {
    const g = forge(key);
    const attributes = Object.entries(g.attributes).map(([name, { array, itemSize }]) => [name, array, itemSize]);
    postMessage({ heroId, key, attributes, index: g.index.array }, [...attributes.map(([, array]) => array.buffer), g.index.array.buffer]);
  }
};
