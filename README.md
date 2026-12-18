# Mozzarella Moon: Night Shift Sandbox

Computer Graphics 2026 term project (JBNU). An interactive 3D sandbox in raw **WebGL 2** (no Three.js): a run-down pizzeria with a security office, CCTV cameras, roll-up doors with door lights, a power meter, and two animatronic robots (Rollo the chef, Pepper the singer) built only from boxes, cylinders and spheres.

It is a test environment, not a full game: every mechanic is triggered by a key or an on-screen button so each requirement can be shown on demand.

## Run it

No build step and no image files are needed (textures are painted on canvases at start-up).

- Open `index.html` in Chrome, Edge or Firefox (WebGL 2), **or**
- run a local server: `python3 -m http.server 8000` and open <http://localhost:8000>.

## Controls

| Key | Action |
| --- | --- |
| A / D | Turn head left / right in the office (in free-fly: strafe) |
| Q / E | Close or open the west / east door |
| Z / C | Toggle the west / east door light (spotlight) |
| Space | Full-screen CCTV view on or off |
| 1 to 5 | Select CCTV camera (also shown on the desk monitor) |
| F | Free-fly camera: W/A/S/D to move, drag the mouse to look, Shift = fast |
| R | Select the other robot |
| T / Y | Select next / previous joint of the selected robot |
| Left / Right arrow | Rotate the selected joint (limits apply) |
| X | Reset all manual joint angles |
| M / N | Walk the selected robot forward / back along its path |
| I | Idle animation on / off |
| L | Bright debug lighting (makes textures easy to see) |
| B | Restore power |
| K | Mute / unmute all sound |
| H | Hide the help text |
| Mouse click | Wall buttons next to each door (door / light), any robot part (selects that robot and joint), the desk monitor (full-screen CCTV; click again to close) |

The panel at the bottom right has a button for every action. Power drains faster with doors closed, door lights on, or the monitor up. Below 50% the hallway lights start to flicker, more and more as the power drops. At 0% the doors open, the lights go out and only the robots' eyes glow.

Each office wall has a window beside the door. The hallway outside stays dark until you switch on that side's door light, so you can check the window and the doorway for a robot.

Debug start states: add a hash to the URL, e.g. `index.html#yaw=-90&walk=Rollo:5&lightW=1&help=0`. Keys: `cam`, `monitor`, `doorW`, `doorE`, `lightW`, `lightE`, `bright`, `out`, `power`, `yaw`, `view=ff:x,y,z,yawDeg,pitchDeg`, `walk=Robot:waypointIndex` (5 = at the window, 6 = at the door), `help`.

## Where each requirement is implemented

| # | Requirement | Where |
| --- | --- | --- |
| 1 | Objects from basic shapes | `src/meshes.js` (box, cylinder/frustum, sphere, quad); `src/world.js` (building, props); `src/robots.js` |
| 2 | Hierarchical transforms | `src/scene.js` (`Node`, `Joint`: `world = parentWorld * local`); robot rigs in `src/robots.js`; desk fan in `src/world.js` |
| 3 | Keyboard interaction | `src/main.js` (`keyActions`, held keys in `update`) |
| 4 | Image texturing | `src/textures.js` (images), `src/gfx.js` (`GFX.texture`: mipmaps, trilinear + anisotropic filtering, REPEAT / CLAMP), UVs in `src/meshes.js` |
| 5 | Phong lighting | `src/shaders.js` (`phongFS`: ambient + diffuse + Phong specular, 8 point/spot lights); per-material ks and shininess in `src/scene.js` |
| 6 | Viewpoint switching / camera movement | `src/main.js`: office head-turn camera, 5 CCTV cameras, free-fly camera |
| 7 | Free features | A: doors, door spotlights and power meter (`src/main.js`, `src/world.js`). B: CCTV monitor rendered to a texture (`GFX.renderTarget`, `screenFS`). C: mouse picking by ray casting (`pickAt`, `rayBox` in `src/main.js`; see `docs/free-feature-3-mouse-picking.md`) |
| + | Extra features | Office windows with alpha-blended glass (Ch.10), hallway lights that flicker as power drops, light zones, synthesized sound. See `docs/extra-features.md` |

## Code layout

```
index.html        page, HUD, loads the scripts in order
lib/              gl-matrix 3.4.3 (same library as HW1)
src/gfx.js        shader/program, mesh, texture, render-target helpers
src/meshes.js     procedural meshes
src/shaders.js    Phong shader and CRT/CCTV screen shader
src/textures.js   painted image textures
src/scene.js      scene graph, joints, materials
src/world.js      building, props, doors, CCTV camera positions
src/robots.js     Rollo and Pepper rigs, waypoints
src/audio.js      synthesized sound effects (Web Audio API)
src/main.js       state, input, lights, render loop, HUD
reference/        previous homework code (HW1, HW2), for reference only
docs/screenshots  screenshots of the current state
```

## Credits and AI use

- Reuses ideas and code from HW1 (joint hierarchy, `drawCube` pattern, camera matrices) and HW2 (`createSphere` formulas and UV layout, diffuse lighting shader, orbit maths).
- `gl-matrix` (MIT license, see `lib/gl-matrix-LICENSE.md`).
- No downloaded models, images or audio; all geometry, textures and sounds are generated by code.
- Sound needs a first key press or click, because browsers block audio before a user gesture.
- The first version of this code base was written with Claude (Anthropic). Record how each member checked and changed it in the report's AI usage section.
