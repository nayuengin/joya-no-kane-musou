import * as T from "three";

// Costume, skin, hair, lacquer and metal share one program; per-vertex `trait` selects the response.
// Vertex alpha is occlusion: creases fall into shade before open surfaces do.
const lighting = `
  vec3 V = normalize(vViewPosition), N = normalize(normal);
  vec3 L = directionalLights[0].direction, sun = directionalLights[0].color / PI;
  vec3 sky = hemisphereLights[0].skyColor / PI, ground = hemisphereLights[0].groundColor / PI;
  float up = dot(N, hemisphereLights[0].direction);
  float facing = saturate(dot(N, V)), wrap = dot(N, L) * .5 + .5;
  float open = vOpen, skinny = step(.5, vTrait.w) * step(vTrait.w, 1.5), hairy = step(1.5, vTrait.w);
  float tone = wrap * mix(.42, 1., open);
  float lit = smoothstep(.47, .515, tone), deep = 1. - smoothstep(.2, .27, tone);
  vec3 cool = mix(vec3(.53, .5, .7), vec3(.84, .6, .62), skinny);
  vec3 dyed = diffuseColor.rgb;
  vec3 shade = dyed * cool * (1. - .3 * deep);
  vec3 ambient = mix(ground, sky, up * .5 + .5);
  vec3 outgoingLight = mix(shade * (ambient * 1.34 + sun * .12), dyed * (sun * .98 + ambient * .66), lit);
  // A third, brighter plane faces the lantern light.
  outgoingLight += dyed * .16 * lit * smoothstep(.86, .9, tone) * (1. - skinny);
  // Transmitted warmth along the terminator keeps skin from turning grey.
  outgoingLight += skinny * dyed * vec3(.13, .035, .03) * smoothstep(.43, .485, tone) * (1. - lit);
  vec3 H = normalize(L + V);
  float gloss = vTrait.x, metal = saturate(vTrait.y);
  float spec = smoothstep(.93, .955, dot(N, H)) * gloss * (1. - hairy) * mix(.35, 1., lit);
  outgoingLight += spec * mix(vec3(.3, .33, .42), dyed * 1.5 + .25, metal);
  // Lacquer and metal reflect a dark courtyard below a bright snow line.
  vec3 R = reflect(-V, N);
  float horizon = smoothstep(-.12, .02, R.y) * (1. - smoothstep(.1, .5, R.y));
  float dome = smoothstep(.12, .9, R.y);
  vec3 polished = dyed * (.34 + 1.25 * horizon + .62 * dome + .32 * lit) + dyed * dyed * horizon * .7;
  outgoingLight = mix(outgoingLight, polished, metal * .82);
  outgoingLight += (1. - metal) * gloss * step(.5, gloss) * (1. - hairy) * horizon * vec3(.05, .06, .1);
  // Hair carries one broken ring of light around the crown.
  float ring = smoothstep(.3, .36, N.y + .12 * V.y) * (1. - smoothstep(.52, .62, N.y + .12 * V.y));
  outgoingLight += hairy * ring * gloss * open * (dyed * .8 + vec3(.035, .045, .08)) * mix(.4, 1., lit);
  #if NUM_DIR_LIGHTS > 1
    float edge = smoothstep(.5, .64, 1. - facing) * smoothstep(.02, .3, dot(N, directionalLights[1].direction));
    outgoingLight += edge * directionalLights[1].color / PI * (dyed * .55 + .07) * mix(.6, 1., open);
  #endif
  outgoingLight += dyed * vTrait.z;
`;

function heroMaterial(map) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, map });
  material.customProgramCacheKey = () => "hero-cel";
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 trait;\nvarying vec4 vTrait;\nvarying float vOpen;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTrait = trait;\nvOpen = color.a;");
    const body = shader.fragmentShader;
    const from = body.indexOf("#include <lights_lambert_fragment>"), to = body.indexOf("#include <envmap_fragment>");
    shader.fragmentShader = (body.slice(0, from) + lighting + body.slice(to))
      .replace("#include <common>", "#include <common>\nvarying vec4 vTrait;\nvarying float vOpen;")
      .replace("#include <map_fragment>", "")
      .replace("#include <color_fragment>", `diffuseColor.rgb *= vColor.rgb;
        #ifdef USE_MAP
          vec4 decal = texture2D(map, vMapUv);
          diffuseColor.rgb = mix(diffuseColor.rgb, decal.rgb, decal.a);
        #endif`);
  };
  return material;
}

// The shell follows the skeleton, keeps an even line on screen and borrows the colour it surrounds.
export const heroInk = new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true });
heroInk.customProgramCacheKey = () => "hero-ink";
heroInk.onBeforeCompile = shader => {
  shader.vertexShader = "attribute vec4 hull;\n" + shader.vertexShader
    .replace("#include <beginnormal_vertex>", "vec3 objectNormal = hull.xyz;")
    .replace("#include <skinning_vertex>", `#include <skinning_vertex>
      float reach = -(modelViewMatrix * vec4(transformed, 1.)).z;
      transformed += normalize(objectNormal) * hull.w * clamp(reach * .00078, .0014, .0075);`);
  shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>",
    "diffuseColor.rgb = mix(vec3(.0052, .0044, .017), vColor.rgb * vec3(.2, .15, .2), .42);");
};

const materials = new Map();
export function heroSurface(heroId, paint) {
  if (!materials.has(heroId)) materials.set(heroId, heroMaterial(paint()));
  return materials.get(heroId);
}
