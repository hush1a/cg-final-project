# Report notes: Spooky Pizzeria

A guide to the whole project for writing the report and recording the demo. It explains what every feature does, where its code is, how it works, and which problems came up along the way. The report template (`.docx`) follows the same order, so a section here can be turned into report text directly.

Short version of the team split:

| Member | Free features | Report notes |
| --- | --- | --- |
| Member 1 | 1. Doors, door spotlights and power meter; 2. CCTV monitor rendered to a texture | `docs/free-feature-1-doors-lights-power.md`, `docs/free-feature-2-cctv.md` |
| Member 2 | 3. Mouse picking (ray casting); 4. Office windows with transparent glass and light zones | `docs/free-feature-3-mouse-picking.md`, `docs/free-feature-4-office-windows.md` |

---

## 1. The project in one paragraph

Spooky Pizzeria is a 3D night-shift sandbox written in raw WebGL 2 (no Three.js). The player sits in the security office of a closed pizzeria. Two robot entertainers, Rollo the chef and Pepper the singer, can walk from their starting rooms to the office along fixed paths. From the office the player can close two roll-up doors, switch on two hallway door lights, look through the windows next to the doors, and watch five CCTV cameras on the desk monitor, all while a power meter drains. It is a test environment, not a full game: every mechanic is triggered by a key, an on-screen button or a mouse click, so each requirement can be shown on demand in the video.

Scene in numbers (counted from the running program): 210 scene-graph nodes, 178 drawn parts, 55 different meshes (about 2,000 triangles), 23 joints (Rollo 12, Pepper 8, desk fan 2, Rollo's dough spinner 1), 21 textures, 8 lights, 5 CCTV cameras. No downloaded models, images or sounds.

## 2. Running it

- Open `index.html` in Chrome, Edge or Firefox, or run `python3 -m http.server 8000` in the project folder and open <http://localhost:8000>.
- A title card appears first. Press any key or click: this only closes the title card and turns on sound. The clock and power start after that.
- Controls are listed in `README.md` and on screen (H hides the help). The most used ones: A/D turn head, Q/E doors, Z/C door lights, Space monitor, 1-5 cameras, F free-fly camera, R/T/Y pick robot and joint, arrow keys rotate the joint, M/N walk the robot, B restore power, K mute, mouse click on buttons, robots and the monitor.
- Debug start states for screenshots: add a hash to the URL, for example `index.html#yaw=-90&walk=Rollo:5&lightW=1&help=0` (look at the west wall, Rollo at the window, west light on). All hash keys are listed in `README.md`.
- In the browser console, `__sandbox` gives access to the state, robots and actions, for example `__sandbox.state.power = 5` to reach the blackout quickly.

## 3. How the code runs

The files are plain scripts loaded in order by `index.html` (no build step, no modules):

| File | What it holds |
| --- | --- |
| `lib/gl-matrix-min.js` | gl-matrix 3.4.3 (`mat4`, `mat3`, `vec3`), the same library as HW1 |
| `src/gfx.js` | WebGL helpers: compile shaders, link programs, `GFX.Mesh` (VAO + buffers + bounding box), `GFX.texture`, `GFX.renderTarget` |
| `src/meshes.js` | Procedural meshes: box, cylinder / cone / frustum, sphere (HW2 formulas), quad. Each has positions, normals, UVs, indices |
| `src/shaders.js` | GLSL ES 3.00 sources: `phongVS` / `phongFS` (lighting) and `screenVS` / `screenFS` (CCTV look) |
| `src/textures.js` | All image textures, painted on 2D canvases at start-up |
| `src/scene.js` | Scene graph (`Node`, `Joint`), materials, shared primitive meshes, `addPart` helper |
| `src/world.js` | The building: rooms, walls with door and window gaps, props, doors, switch panels, lamps, CCTV camera list |
| `src/robots.js` | Rollo and Pepper: their joint hierarchies, walk and idle animations, paths (waypoints) |
| `src/audio.js` | All sound, synthesized with the Web Audio API |
| `src/main.js` | Everything that runs: state, input, picking, lights, cameras, the render loop, HUD and buttons |

Start-up (`src/main.js`, top to bottom):

1. Get a WebGL 2 context, compile the two shader programs, build the textures, materials and meshes.
2. Build the world and the two robots, and add the robots to the world's root node.
3. Sort every drawn node into one of three draw lists: opaque Phong objects, transparent glass, and the CCTV screen.
4. Give every object a light zone (office or outside), create the CCTV render target (512 × 384).
5. Set up the state object, keyboard, mouse and the on-screen buttons, read the URL hash, start the loop.

Every frame (`frame()` → `update()` → render):

1. `update(dt)`: held keys (head turn, joint rotation, free-fly movement), clock and power drain, blackout, door shutters rolling, robot walking and animation, lamp flicker, button lamps, sound levels. `dt` is clamped to at most 0.05 s.
2. `world.root.update(identity)`: walks the scene graph and computes every world matrix as `parentWorld * local`.
3. CCTV pass: render the whole scene from the selected CCTV camera into the 512 × 384 texture.
4. Main pass: render the scene from the player's eye to the canvas (opaque objects, then glass, then the monitor screen). If the monitor is up, draw the CCTV texture full screen on top.
5. Update the HUD text (clock, power, usage, camera name, selected joint, hover label).

## 4. Basic requirements (1 to 6)

### 4.1 Objects from basic shapes (Ch.03)

- Four mesh generators in `src/meshes.js`: `boxData` (24 vertices, so each face has its own normal and UVs), `cylinderData` (one function for cylinders, cones and frustums, with side normals tilted for slanted sides, plus caps), `sphereData` (latitude / longitude rings, the same formulas as HW2 task 1), `quadData`.
- Every object in the scene is one of these meshes, scaled and placed by the scene graph: walls and floors are boxes, table legs are cylinders, Pepper's skirt is a frustum, heads and joints are spheres, the glass and screen are quads.
- Two robots, all furniture, the stage, kitchen equipment, doors, desk props and the fan are built this way: 178 parts in total.
- Problem: the HW2 sphere uses clockwise triangles. With back-face culling on, the outside of the sphere would be culled. Fixed by changing the index order to counter-clockwise (`first, first + 1, second` and `second, first + 1, second + 1`).

### 4.2 Hierarchical transforms (Ch.04)

- `src/scene.js`: every `Node` has a `local` and a `world` matrix, and `update()` computes `world = parentWorld * local` recursively. This is the HW1 robot-arm idea (clone the parent matrix, then translate and rotate) turned into a reusable structure.
- `Joint` is a node whose local matrix is `T(pos) * R(axis, rest + angle + animation)`, clamped to `[min, max]`. `angle` is what the arrow keys change, `animation` is added by the idle and walk animations, `rest` is the starting pose.
- Rollo: pelvis → waist → (neck → head), (shoulder → elbow → wrist → rolling pin) × 2 arms with a spinning dough on one hand, and hip → knee for both legs. Pepper: base spin → torso → neck tilt → head turn → jaw, plus two arms. The desk fan: base → yaw (swings) → blades (spin). The robot's root node itself is `T(position) * Ry(yaw) * S(scale)`, so moving the root walks the whole robot.
- Example to show: select Rollo's shoulder (T/Y) and rotate it with the arrows: the elbow, wrist and rolling pin follow. The HUD shows the selected joint and its angle.
- Problem: when the robots reached the office door they faced the wrong way (their walking direction). Fixed with a final yaw per robot that they turn to once they stand at the window or the door (`finalYaw`, `faceOfficeFrom` in `src/robots.js`).

### 4.3 Keyboard interaction

- `src/main.js`: `keyActions` maps a key code to an action for one-press keys (doors, lights, cameras, robot and joint selection, walking). Held keys are stored in a `Set` and read every frame in `update()` for smooth motion (A/D head turn, arrow keys joint rotation, WASD free-fly).
- The keys only change the `state` object (for example `state.doors.west.closed`). Nothing is drawn directly from the input: the next frame reads the state and builds the matrices again. This is the same input → state → render cycle as HW1, but in a `requestAnimationFrame` loop.
- Joint rotation uses the joint limits, so a joint stops at its limit like HW1's elbow.
- M / N walk the selected robot to its next / previous waypoint: it turns toward the target, moves at a fixed speed, and the walk animation swings its legs and arms.
- Every key action also has an on-screen button (bottom right) and the main ones can be clicked in the scene (free feature 3).
- Problem: on the first frame the time step was negative, so the clock showed "-1 AM" and the power 101%. Fixed by clamping `dt` to `[0, 0.05]`.

### 4.4 Image texturing (Ch.08)

- `src/textures.js` paints 21 textures on 2D canvases at start-up (checker floors, striped and tiled walls, wood, gingham cloth, brushed steel, shutter slats, curtains, pizza, pizza box print, posters, the "SPOOKY PIZZERIA" banner). They are real images; only the source is a canvas instead of a file, so the project needs no image files and no server.
- `GFX.texture` in `src/gfx.js` uploads them with `UNPACK_FLIP_Y` (so v points up), generates mipmaps, uses `LINEAR_MIPMAP_LINEAR` (trilinear) filtering and 8× anisotropic filtering when available. Wrap mode is `REPEAT` for tiled surfaces (floors, walls) and `CLAMP_TO_EDGE` for decals (posters, banner, pizza box).
- UVs: boxes for walls and floors use world-space UVs (`tile` option in `boxData`), so a long wall repeats its pattern instead of stretching it. Spheres use the HW2 longitude / latitude UVs.
- In the shader the texture colour is multiplied by the material's diffuse colour.
- Problems: the kitchen floor first used the wall tile texture (with a blue stripe) and looked wrong, so it got its own checker texture; the banner text was clipped and was made smaller; the ceiling texture was too dark to see and was made lighter.

### 4.5 Phong lighting (Ch.09)

- `phongFS` in `src/shaders.js`: per-fragment ambient + diffuse + specular. Specular uses Phong's reflection vector, `R = reflect(-L, N)` and `pow(max(R · V, 0), shininess)`.
- 8 lights: desk lamp, 2 dining lamps, kitchen lamp, 2 hallway lamps (point lights), and the 2 door lights (spotlights with a smooth cone, outer 45°, inner 25°). Attenuation is `1 / (1 + 0.09 d + 0.032 d²)`.
- Every material has its own diffuse colour, specular colour and shininess (`makeMaterials` in `src/scene.js`): the robots' steel and chrome have strong, sharp highlights (shininess 60 to 90), cloth and wood are almost matte, the glass is very shiny (140). Emissive colour is added for lamps, robot eyes and button lights.
- Normals are transformed with the normal matrix (inverse transpose of the model matrix, `mat3.normalFromMat4`), because many parts are scaled non-uniformly (for example the shutter).
- L toggles a bright debug light to see textures clearly.
- Problems: the door spotlight was too strong and washed Rollo out to white, so its intensity was lowered and it was moved to the hallway ceiling. Light also went through walls (there are no shadows): see light zones in free feature 4.

### 4.6 Viewpoint switching and camera movement (Ch.05)

- Office camera: the player's eye is fixed at the chair, A/D turn the head (yaw clamped to about ±100°). View matrix by `mat4.lookAt(eye, eye + direction, up)`.
- CCTV cameras: 5 fixed cameras (stage, dining, kitchen, west hall, east hall), each with its own eye and target, and its own 68° 4:3 projection. Keys 1-5 switch the camera, Space shows it full screen.
- Free-fly camera (F): WASD moves, dragging the mouse changes yaw and pitch, Shift is faster.
- Projection: `mat4.perspective` with the canvas aspect ratio, recomputed when the window is resized.

## 5. Free features (owners and key points)

Each feature has a full report draft in `docs/`. The points below are the ones to make sure the report explains.

### Free feature 1: doors, door spotlights and power meter (member 1)

- Q / E close the roll-up shutters, Z / C switch the hallway spotlights, clickable wall buttons with indicator lamps.
- The shutter rolls up by scaling its height around the top edge: `T(top) * S(1, s, 1) * T(0, -h/2, 0)`, `s = 1 - open`.
- Power drain per second: 0.2 + 0.35 per closed door + 0.3 per light on + 0.25 with the monitor up. At 0% everything shuts down and only the robot eyes glow; B restores power.
- Details: `docs/free-feature-1-doors-lights-power.md`.

### Free feature 2: CCTV monitor rendered to a texture (member 1)

- Two render passes per frame: the scene from the CCTV camera into a framebuffer texture, then the main view, where the desk monitor samples that texture.
- The monitor is skipped while rendering into its own texture (no feedback loop).
- `screenFS` gives the CRT look: green tint, scanlines, noise, vignette, a moving tearing band, static after switching.
- Details: `docs/free-feature-2-cctv.md`.

### Free feature 3: mouse picking (member 2)

- Mouse position → NDC → two points (near and far plane) through `inverse(projection * view)` → into each object's local space with `inverse(world)` → ray / bounding box slab test → nearest hit wins.
- Click a wall button, a robot part (selects the joint it hangs from) or the monitor; hovered objects glow and are named at the top right.
- Details: `docs/free-feature-3-mouse-picking.md`.

### Free feature 4: office windows with transparent glass and light zones (member 2)

- Window gaps in the office walls with a frame and a glass pane, drawn in a second pass with alpha blending: after the opaque objects, sorted far to near, depth writes off, culling off.
- Schlick's Fresnel approximation makes the glass clear when seen straight on and more mirror-like at shallow angles.
- Light zones: lights only affect objects in their zone, so the desk lamp does not light the robots through the wall and the hallway really is dark until the door light is on.
- Details: `docs/free-feature-4-office-windows.md`.

## 6. Extra work (not counted as free features)

These can go in a short "additional features" section. Details in `docs/extra-features.md`.

- Hallway lights flicker more and more below 50% power (`hallFlicker()`), and go out in a blackout.
- Sound synthesized with the Web Audio API (`src/audio.js`): doors, lights, camera switches, footsteps that get louder as a robot comes closer and are panned left or right, ambient hum and drone. No audio files.
- Title card at start-up (`#intro` in `index.html`) that also serves as the video intro.
- Idle animations: Pepper sways and sings (jaw), Rollo spins his dough, the desk fan swings and spins.

## 7. Problems and how they were fixed

| Problem | Cause | Fix |
| --- | --- | --- |
| The HW2 sphere could not be reused as it was | Its triangles are clockwise, so back-face culling removes the outside | Reversed the index order to counter-clockwise |
| Clock showed "-1 AM" and power 101% at start | Negative time step on the first frame | Clamp `dt` to `[0, 0.05]` |
| Door spotlight washed Rollo out | Spotlight too strong and too close | Lower intensity, moved to the hallway ceiling, aimed away from the office |
| Robots faced away from the office at the door | Their yaw followed the walking direction | Turn to a final yaw at the window and door waypoints |
| Desk lamp lit the robot in the hallway through the wall; door light seemed useless | No shadows, so light ignores walls | Light zones (free feature 4) |
| Kitchen floor looked wrong | It used the wall tile texture with a stripe | Separate kitchen floor texture |
| Banner text clipped; ceiling too dark | Font too big; texture too dark | Smaller font; lighter ceiling texture |
| Background sound too loud, door-open sound too quiet | Gain values | Measured levels with an analyser and retuned |

## 8. How it was checked

The program was tested in headless Chrome with scripts that press keys, click, and read the program state: doors, lights, monitor, all 5 cameras, head turn limits, joint rotation and limits, joint and robot selection, walking, free-fly, blackout and restore, the clock, picking of buttons / robot joints / the monitor through the glass, flicker levels at different power, every sound, the title card, and no console errors. All checks pass. It has not been measured on every graphics card; if it is slow on a laptop, a smaller window helps.

## 9. AI usage (facts for the report's AI section)

The report must describe AI use accurately. Facts about this project:

- Tool: Claude (Anthropic), used through a chat-based coding assistant connected to the project's GitHub repository.
- Used for: brainstorming and planning the concept and the 7 requirements; writing the first version of the code base (engine, scene, robots, features) on top of the HW1 and HW2 code; adding features on request (mouse picking, windows, flicker, sound, title card); testing in a headless browser; drafting README, these notes and the report template.
- Decided by the team: theme, names, rules (no downloaded models, sandbox instead of full game, sound made in code), which features to build and who owns which feature.
- Each member should add, in their own words, how they checked and changed the generated code (what they read, ran, tested, modified, and which parts they can explain), as the course asks.

## 10. External resources

- gl-matrix 3.4.3 (MIT license), `lib/`.
- Our own HW1 (robot arm: joint hierarchy, `drawCube` pattern, camera matrices) and HW2 (sphere formulas and UVs, diffuse lighting shader, orbit maths) code, kept in `reference/`.
- No downloaded models, textures, fonts or sounds. Textures are painted by code; sounds are synthesized.

## 11. Demo video plan (30 to 60 seconds after the intro)

1. Title card, then press a key (intro).
2. Look around the office with A / D; point out the HUD (clock, power, usage). (Requirement 3, 6)
3. Press 1-5 to flip through the CCTV cameras, Space for full screen. (Requirement 6, free feature 2)
4. Free-fly (F) past Pepper on the stage and Rollo in the kitchen; L for bright light to show textures, L again for night lighting and specular highlights. (Requirements 1, 4, 5)
5. Select Rollo's shoulder and elbow (T / Y), rotate with the arrows: the arm follows. (Requirement 2)
6. M walks Rollo to the west window; Z switches the hallway light and he appears through the glass; glance at the glass from an angle. (Free feature 4)
7. Click Rollo's head through the window (selects his neck), click the door button: the shutter rolls down. (Free features 3, 1)
8. Set power low (console `__sandbox.state.power = 5` or wait): the lights flicker, then the blackout, eyes glowing in the dark. B restores. (Free feature 1)

## 12. Submission checklist

- Report PDF: `CG_project_[StudentID or TeamName]_report.pdf` with the five required parts: project introduction, AI usage, requirements and concepts with screenshots, individual free features with owners and contributions, external resources.
- Project ZIP: `CG_Project_[StudentID or TeamName].zip` with the source code and `README.md` (the whole repository minus `.git`).
- Demo video: `CG_project_[StudentID or TeamName]_demo.mp4`.
- Deadline: December 18, 2026, 23:59:59.
