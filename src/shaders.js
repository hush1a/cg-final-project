'use strict';

// ============================================================================
// shaders.js: GLSL ES 3.00 sources.
//  - phong: per-fragment Phong lighting with up to 8 point/spot lights (HW2 shader extended),
//    light zones, and a Fresnel term for transparent glass
//  - screen: CRT/CCTV look for the camera feed (scanlines, static, green tint)
// ============================================================================

const SHADERS = {};

SHADERS.phongVS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProj;
uniform mat3 uNormalMat;   // inverse-transpose of the model matrix (correct under non-uniform scale)
uniform vec2 uUVScale;

out vec3 vPos;
out vec3 vNormal;
out vec2 vUV;

void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vPos = world.xyz;
  vNormal = uNormalMat * aNormal;
  vUV = aUV * uUVScale;
  gl_Position = uProj * uView * world;
}
`;

SHADERS.phongFS = `#version 300 es
precision highp float;
#define MAX_LIGHTS 8

uniform vec3 uCamPos;
uniform sampler2D uTex;
uniform bool uUseTex;

// Material (per object): kd comes from colour * texture, plus specular and emissive terms.
uniform vec3 uColor;
uniform vec3 uKs;
uniform float uShininess;
uniform vec3 uEmissive;
uniform float uAlpha;                  // 1 = opaque; < 1 for glass (blended in the output merger)

uniform vec3 uAmbient;                 // global ambient light
uniform vec3 uLightPos[MAX_LIGHTS];
uniform vec3 uLightCol[MAX_LIGHTS];    // colour * intensity, (0,0,0) = off
uniform vec3 uLightDir[MAX_LIGHTS];    // spot direction (unused by point lights)
uniform vec2 uLightCone[MAX_LIGHTS];   // x = cos(outer), y = cos(inner); x < -1.5 means point light
// Light zones: there are no shadows, so light would pass through walls. A light with zone 0 lights
// everything; a light with zone z > 0 only lights objects in the same zone (1 = office).
uniform int uLightZone[MAX_LIGHTS];
uniform int uZone;

in vec3 vPos;
in vec3 vNormal;
in vec2 vUV;
out vec4 outColor;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vPos);
  bool glass = uAlpha < 1.0;
  if (glass && !gl_FrontFacing) N = -N;   // glass is drawn without culling: light both sides
  vec3 base = uColor;
  if (uUseTex) base *= texture(uTex, vUV).rgb;

  vec3 color = uAmbient * base;
  vec3 specularSum = vec3(0.0);
  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (dot(uLightCol[i], uLightCol[i]) < 1e-6) continue;
    if (uLightZone[i] != 0 && uLightZone[i] != uZone) continue;
    vec3 toLight = uLightPos[i] - vPos;
    float dist = length(toLight);
    vec3 L = toLight / dist;
    float attenuation = 1.0 / (1.0 + 0.09 * dist + 0.032 * dist * dist);

    float spot = 1.0;
    if (uLightCone[i].x > -1.5) {
      float cosAngle = dot(-L, normalize(uLightDir[i]));
      spot = smoothstep(uLightCone[i].x, uLightCone[i].y, cosAngle);
    }

    float diffuse = max(dot(N, L), 0.0);
    // Phong specular: reflect the light direction about the normal and compare with the view direction.
    vec3 R = reflect(-L, N);
    float specular = diffuse > 0.0 ? pow(max(dot(R, V), 0.0), uShininess) : 0.0;

    vec3 light = uLightCol[i] * attenuation * spot;
    color += light * diffuse * base;
    specularSum += light * specular * uKs;
  }
  color += specularSum + uEmissive;

  float alpha = uAlpha;
  if (glass) {
    // Schlick's Fresnel approximation: glass reflects more and lets less through at grazing
    // angles (F0 = 0.04 for glass). Bright highlights stay visible even where the pane is clear.
    float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    alpha = mix(uAlpha, 0.9, fresnel);
    alpha = max(alpha, min(1.0, max(specularSum.r, max(specularSum.g, specularSum.b))));
  }
  outColor = vec4(color, alpha);
}
`;

SHADERS.screenVS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProj;
uniform bool uFullscreen;
uniform vec2 uFullScale;

out vec2 vUV;

void main() {
  vUV = aUV;
  if (uFullscreen) gl_Position = vec4(aPos.xy * 2.0 * uFullScale, 0.0, 1.0);
  else gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
}
`;

SHADERS.screenFS = `#version 300 es
precision highp float;

uniform sampler2D uFeed;
uniform float uTime;
uniform float uStatic;    // 0..1, extra noise (camera switch, weak signal)
uniform float uBrightness;

in vec2 vUV;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = vUV;
  // Occasional horizontal tearing band that drifts down the screen.
  float band = smoothstep(0.0, 0.02, fract(uv.y - uTime * 0.07)) * (1.0 - smoothstep(0.02, 0.05, fract(uv.y - uTime * 0.07)));
  uv.x += band * 0.02 * sin(uTime * 30.0 + uv.y * 50.0);

  vec3 c = texture(uFeed, uv).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c, vec3(lum) * vec3(0.62, 1.0, 0.72), 0.75);        // green phosphor tint
  c *= 0.78 + 0.22 * sin(vUV.y * 900.0);                        // scanlines
  float n = hash(vUV * vec2(640.0, 480.0) + fract(uTime) * 91.0);
  c = mix(c, vec3(n), uStatic) + (n - 0.5) * 0.07;              // static noise
  vec2 d = vUV - 0.5;
  c *= 1.0 - dot(d, d) * 1.6;                                   // vignette
  outColor = vec4(c * uBrightness, 1.0);
}
`;
