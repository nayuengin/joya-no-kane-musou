import { Form, skins } from "../form.js";
import { skeleton } from "../rig.js";
import { CHARTS } from "./charts.js";
import * as kitsune from "./kitsune.js";
import * as oni from "./oni.js";
import * as miko from "./miko.js";
import * as tengu from "./tengu.js";
import { gear } from "./props.js";

export const books = { kitsune, oni, tengu, miko };

export function model(heroId, charts = CHARTS[heroId]) {
  const form = new Form(skeleton(heroId), charts), w = skins(form.rig);
  for (const part of books[heroId].body) part(form, w);
  return form;
}
// The figure and what it carries are separate meshes with a painted sheet each.
export const gearOf = heroId => heroId + "-gear";
export const forge = key => (books[key] ? model(key) : gear(key.slice(0, -5), CHARTS[key])).geometry();
