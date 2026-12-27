import { skeleton } from "../rig.js";
import { Sculpt } from "../sculpt.js";
import * as kitsune from "./kitsune.js";
import * as miko from "./miko.js";
import * as oni from "./oni.js";
import * as tengu from "./tengu.js";

export const books = { kitsune, oni, tengu, miko };

export function forge(heroId) {
  const rig = skeleton(heroId), sculpt = new Sculpt(rig.index);
  for (const part of books[heroId].parts) part(sculpt, rig);
  return sculpt.geometry();
}
