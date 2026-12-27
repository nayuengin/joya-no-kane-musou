// Worker entry: builds one figure per message and hands its arrays over without copying.
import { forge } from "./avatars/forge.js";

onmessage = ({ data: heroId }) => {
  const g = forge(heroId);
  const attributes = Object.entries(g.attributes).map(([name, { array, itemSize }]) => [name, array, itemSize]);
  postMessage({ heroId, attributes, index: g.index.array }, [...attributes.map(([, array]) => array.buffer), g.index.array.buffer]);
};
