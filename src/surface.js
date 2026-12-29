import * as T from "three";

// Figures wear one painted sheet each and share this program. The paint already holds folds and soft shadow,
// so light adds one cel step per material, a rim and the glint of metal. `kind` is the material from form.js.
const lighting = `
  vec3 V = normalize(vViewPosition), N = normalize(normal);
  vec3 L = directionalLights[0].direction, sun = directionalLights[0].color / PI;
  vec3 ambient = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, dot(N, hemisphereLights[0].direction) * .2 + .5) / PI;
  float skin = step(.5, vKind) - step(1.5, vKind), hair = step(1.5, vKind) - step(2.5, vKind), metal = step(2.5, vKind) - step(3.5, vKind), face = step(3.5, vKind) - step(4.5, vKind), sheer = saturate((vKind - 4.5) * 2.);
  float soft = skin + face, wrap = dot(N, L) * .5 + .5, facing = saturate(dot(N, V));
  float blur = .108 + soft * .18 + hair * .04, lit = smoothstep(.4 - blur * .5, .4 + blur * .5, wrap), deep = 1. - smoothstep(.12, .27, wrap);
  vec3 dyed = mix(diffuseColor.rgb, vec3(.96,.92,.94), saturate(-vKind)), light = sun * 1.08 + ambient * .76;
  light = mix(vec3(dot(light, vec3(.3333))), light, .2) * 1.05; // the paint is already balanced: lamps may only hint at their hue
  vec3 tint = mix(mix(vec3(.83, .82, .9), vec3(.82, .79, .87), hair), vec3(1., .93, .92), soft) * (1. - .13 * deep * (1. - face));
  vec3 outgoingLight = dyed * light * mix(tint, vec3(1.), lit);
  outgoingLight += metal * dyed * smoothstep(.9, .96, dot(N, normalize(L + V))) * .35;
  float edge = pow(1. - facing, 2.9), room = 1. - .9 * smoothstep(.12, .8, dot(dyed, vec3(.21, .72, .07))); // pale cloth has no headroom left for a rim
  outgoingLight += (1. - soft) * dyed * light * smoothstep(.42, .75, edge) * mix(.22, .4, hair) * room;
  outgoingLight = mix(outgoingLight, vec3(.95, .92, .95) * light, sheer * smoothstep(.85, .48, facing) * .96 * (1. - smoothstep(.5, .9, abs(dot(V, hemisphereLights[0].direction))))); // gauze whitens along its outline, not from above
  #if NUM_DIR_LIGHTS > 1
    outgoingLight += smoothstep(.3, .5, edge) * smoothstep(.05, .4, dot(N, directionalLights[1].direction)) * directionalLights[1].color / PI * (dyed * .5 + .05) * (1. - .6 * soft) * (1. - .55 * metal) * room;
  #endif
`;

export function heroSurface(map) {
  const material = new T.MeshLambertMaterial({ map });
  material.customProgramCacheKey = () => "hero";
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float kind;\nvarying float vKind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKind = kind;");
    const body = shader.fragmentShader;
    const from = body.indexOf("#include <lights_lambert_fragment>"), to = body.indexOf("#include <envmap_fragment>");
    const sharp = T.ShaderChunk.map_fragment.replace("vMapUv )", "vMapUv, -.8 )"); // finer mip level keeps eyes and trims crisp
    shader.fragmentShader = (body.slice(0, from) + lighting + body.slice(to)).replace("#include <map_fragment>", sharp).replace("#include <common>", "#include <common>\nvarying float vKind;");
  };
  return material;
}
