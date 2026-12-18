# Free feature 1: operable doors, door spotlights and power meter

Draft text for report section 4 ("Individual free features"). Replace the owner line with the member's name.

**Owner:** _(member 1 name)_

## What it does

The player operates two security doors and two door lights from the office, and a shared power meter limits how long they can be used.

- **Q / E** close or open the west / east door. The door is a roll-up shutter that animates over about 0.3 s.
- **Z / C** toggle the west / east door light. Each is a real spotlight in the hallway ceiling just outside the office, aimed down into the hallway, so a robot standing at the door or at the window is lit only while the light is on.
- A small wall panel next to each door has two buttons: the door button (green open, red closed) and the light button (yellow when on). They can also be clicked with the mouse.
- The power meter (top left) drains faster for each door closed, light on, or monitor up. At 0% the building blacks out: doors open, door lights and monitor die, only the robots' eyes glow. **B** restores power.
- The on-screen buttons do the same as the keys.

## How it works

| Part | Where | Idea |
| --- | --- | --- |
| Input | `src/main.js`: `actions.doorW` etc., `keyActions`, and `click()` for the wall buttons | Keys, buttons and clicks flip booleans in `state`; nothing is drawn directly from input. Blocked while the power is out. |
| Roll-up shutter | `src/main.js` `update()` ("doors roll up/down"), mesh in `src/world.js` (`shutter-west` / `shutter-east`) | `state.doors[side].open` moves toward 0 or 1 at 3.5 per second. The shutter's matrix is `T(x, 2.45, 4.6) * S(1, s, 1) * T(0, -1.225, 0)` with `s = 1 - open`. Scaling only the height about the top edge makes the shutter roll up into the lintel. The shutter hides when `s` is almost 0. |
| Normals under scaling | `src/main.js` (`mat3.normalFromMat4`), `src/shaders.js` `phongVS` | The shutter is scaled non-uniformly, so lighting uses the inverse-transpose normal matrix instead of the model matrix. |
| Door spotlights | `src/main.js` `computeLights()`, `src/shaders.js` `phongFS` | Lights 6 and 7 are spotlights in the hallway ceiling right outside the office wall, pointing down and away from the office. In the fragment shader the spot factor is `smoothstep(cosOuter, cosInner, dot(-L, spotDir))` (outer 45 degrees, inner 25 degrees). It multiplies the Phong diffuse and specular terms, with distance attenuation `1 / (1 + 0.09 d + 0.032 d^2)`. A light that is off has colour (0, 0, 0) and the shader skips it. |
| Panel buttons and fixtures | `src/main.js` `update()` ("indicator lamps"), `src/world.js` (switch panel) | Emissive materials whose colour is set from the state each frame; the hallway fixture glows while its light is on. |
| Power meter | `src/main.js` `update()` ("clock and power") | `drain = 0.2 + 0.35 per closed door + 0.3 per light + 0.25 for the monitor` (percent per second), multiplied by the frame time. At 0 the state flips to `powerOut`, which also changes the ambient light, the point lights, the ceiling lamps and the HUD (`computeLights`, `frame`, `updateHud`). |

## Concepts used

Ch.04 transforms (translation and non-uniform scale for the shutter), Ch.09 lighting (spotlight cone, attenuation, Phong specular), keyboard-driven state, emissive materials.

## How to show it in the demo video

1. Look at the west door (hold **A**), press **Z**: the hallway lights up.
2. Press **M** with Rollo selected several times until he stands at the door; the spotlight shows him.
3. Press **Q**: the shutter rolls down and the lamp turns red.
4. Watch the power drop, or open the browser console and type `__sandbox.state.power = 3` to reach the blackout quickly. Press **B** to restore.
