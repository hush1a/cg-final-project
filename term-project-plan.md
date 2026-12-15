# Night shift horror CG term project plan

Dec 15, 2026 @Bayu Putra Ibana

## Summary

A night-shift horror sandbox in the style of Five Nights at Freddy's fits the term project well. It is a 2-person team project in WebGL 2, so it needs 2 free features and earns the 5-point team bonus. It naturally covers all 7 requirements: a security office, animatronic rigs (hierarchical transforms), camera monitors (viewpoint switching), door lights (Phong lighting) and keyboard-driven doors.

The game should be an original concept with similar mechanics, not a replica. FNaF's characters, names, art, rooms and sounds are copyrighted, and qualifying projects go to a public online exhibition. The grading also rewards class concepts working correctly over feature count, so a small original scene built well scores better than a big copy.

Constraints from the requirements PDF:

- **Deadline:** December 18, 2026, 23:59:59. Late work loses 20% per day and is not accepted after 2 days.
- **Platform:** raw WebGL and shaders, as in class. Three.js is not allowed.
- **Models:** build objects from basic shapes such as cubes and spheres. No downloaded models: everything is primitive-built.
- **Code base:** build on HW1 (robot arm) and HW2 (solar system, textures, Phong) code, not AI-written code from scratch. All AI use goes in the report.
- **Grading:** code 50, qualitative 10 (from the demo video), report 40. Teams get +5.
- **Deliverables:** project ZIP with README.md, report PDF, and a demo MP4 of about 30 to 60 seconds of gameplay after a short intro.

## Original concept: Graveyard Shift at Mozzarella Moon

Mozzarella Moon is a run-down family pizzeria whose robot entertainers keep moving after closing time. You sit in the security office at night and watch them through the cameras. The pizzeria theme and the mechanics follow the genre, but the name, characters and layout are our own, and there are no animal mascots.

### Automatons (all original)

| Name | Look | Rig hierarchy | Material |
| --- | --- | --- | --- |
| Chef Rollo | Stocky steel chef robot with a tall chef hat, holding a rolling pin | torso → shoulders → elbows → wrists → rolling pin; head → hat; a dough disc that spins when tossed | Brushed steel, strong specular |
| Pepper | Stage singer with a round head on a spring neck, holding a microphone | base → torso → neck spring → head → jaw; arms → microphone | Glossy painted plastic, medium specular |
| Dash (stretch) | Boxy delivery robot on wheels carrying a pizza box | chassis → wheels; chassis → lift arm → pizza box → lid | Matte red plastic, low specular |

Each robot's eyes are small spheres with an emissive term, so they glow when the lights go out.

### Building layout

- **Security office** (south): desk, CRT monitor, desk fan, pizza box, two shutter doors (west and east) with a light button beside each.
- **Dining hall** (center): tables with checkered tablecloths and a stage where Pepper performs. Camera 1 (stage) and Camera 2 (tables).
- **Kitchen** (north-west): pizza oven, counter, Chef Rollo's start point. Camera 3.
- **West hallway** and **East hallway**: lead to the office doors, with posters on the walls. Cameras 4 and 5.

Five spaces are enough. Each room is a textured box with a few props, so the modeling stays small.

## Sandbox demo and controls

The project is an interactive sandbox, not a full game. There is no enemy AI and no win or lose state. Every mechanic is triggered by a key or an on-screen button, so the demo video can show each requirement on demand. This matches the brief, which says to prioritize class concepts working over adding features.

One optional **"Play night"** button runs a short scripted sequence of about 20 seconds: the clock ticks, Chef Rollo walks down the west hallway, the door light shows him, the door slams, the power runs out and his eyes glow in the dark. It is a fixed timeline of keyframes, not AI, and gives the video a strong ending.

A side control panel (HTML buttons over the canvas) mirrors the keys, shows the clock and power meter, and lists the current camera.

| Key | Action |
| --- | --- |
| A / D | Turn head left and right in the office |
| Q / E | Close or open the west / east door |
| Z / C | Toggle the west / east door light |
| Space | Raise or lower the camera monitor |
| 1 to 5 | Switch CCTV camera |
| F | Free-fly camera on or off (WASD + mouse) |
| R / T | Select a robot / select a joint |
| Arrow keys | Rotate the selected joint |
| M | Move the selected robot to the next room on its path |
| P | Play the scripted night sequence |
| L | Toggle bright debug lighting, so textures are visible in the video |

## Requirements mapped to CG techniques

Each of the 7 required items has one clear owner feature in the game, and each builds on HW1 or HW2 code.

| # | Requirement | Where it shows in the game | Technique and source |
| --- | --- | --- | --- |
| 1 | N+ objects from basic shapes | Automatons, desk, fan, doors, props, rooms | Cube, cylinder, sphere meshes with normals and UVs (Ch.03) |
| 2 | Hierarchical transforms | Automaton rigs; desk fan (base → neck → spinning blades); winding keys | Scene graph with a matrix stack, from the HW1 arm and HW2 orbits (Ch.04) |
| 3 | Keyboard interaction | Doors, lights, monitor, head turning, debug joint control | Key state map updating transforms each frame |
| 4 | Image texturing | Checker floor tiles, checkered tablecloths, wallpaper, posters, wood desk, pizza box print, CCTV static | UV mapping, REPEAT wrap for floors and walls, mipmaps + LINEAR\_MIPMAP\_LINEAR filtering (Ch.08, HW2) |
| 5 | Phong lighting | Ceiling lamps per room, door lights as spotlights, desk lamp; steel vs plastic vs wood materials | Per-fragment Phong with several point lights and per-material ka, kd, ks, shininess (Ch.09, HW2) |
| 6 | Viewpoint switching / camera movement | Office head-turn camera, 5 CCTV cameras, debug free-fly | lookAt view matrices and perspective projection; camera switch by key (Ch.05) |
| 7 | Free features (1 per member) | See the options below | Must not double-count items 1 to 6 |

### Free features: one per member

With 2 members the project needs 2 free features, each with a named owner in the report and video. Recommended split:

| Owner | Free feature | What it shows | Difficulty |
| --- | --- | --- | --- |
| Member A | **Doors, door lights and power meter** | Animated shutters and spotlights operated by key or button; power drains while they are on; at 0% the lights fade and robot eyes glow (emissive term) | Easy to medium |
| Member B | **CCTV monitor rendered to texture** | A CCTV camera's view drawn into a framebuffer and shown on the office monitor, with a static-noise and scanline fragment shader | Medium |

Backup options if one is too hard: mouse picking of the door buttons by ray casting (Ch.12), or a jumpscare camera turn with quaternion slerp (Ch.11). Neither of these is required for full marks.

## Starting code from HW1 and HW2

HW1 is the engine base: it already runs WebGL 2 with `#version 300 es` shaders, gl-matrix `mat4`, a unit cube drawn with `drawCube(modelMatrix, color)`, `lookAt` and `perspective`, and a clone-translate-rotate joint chain (shoulder → elbow → wrist) driven by keydown events. The robot rigs reuse that pattern for every joint.

| From | Reuse for | Change needed |
| --- | --- | --- |
| HW1 `hw01_*.js` | Program setup, cube buffers, camera matrices, key handling, joint hierarchy | Split into modules; add normals and UVs to the cube; make `drawCube` take a material and a texture |
| HW1 `drawRobotArm()` | Rollo's arm and every other joint chain | Generalize into a small scene-graph node (local matrix + children) |
| HW2 `task1_geometry.js` | `createSphere()` with normals and UVs | Use for heads, eyes, joints; add a cylinder generator in the same style |
| HW2 `task2_lighting.js` | Ambient + diffuse fragment shader | Port to GLSL 300 es; add specular, several point lights, spotlights for doors, per-material shininess |
| HW2 `task3_animation.js` | Translate × rotate orbit math | Same pattern for the desk fan and spinning pieces |

Missing from the uploads: the `lib/gl-matrix-min.js` file and the HW2 main HTML/JS template (texture loading, buffers). The texture loader must come from that template or class notes.

## Scope tiers

Tier 1 meets every requirement and is the target. Tier 2 makes the video look finished. Tier 3 only after the video and report are safe.

### Tier 1: must have (all 7 requirements)

- Office, dining hall with stage, kitchen and two hallways as textured boxes with a few props.
- Chef Rollo and Pepper with full hierarchical rigs, idle animations (pin rolling, singing) and manual joint control.
- Desk fan with a spinning hierarchy.
- Phong shader with 3 or more point lights and distinct steel, plastic and wood materials.
- Office camera with head turning, 5 CCTV cameras switched by number keys, free-fly camera.
- Free feature A: doors, door lights and power meter.
- Free feature B: CCTV monitor rendered to texture. If it fails, a full-screen camera switch still meets requirement 6, and the backup free feature takes its place.

### Tier 2: should have (demo polish)

- Control panel with buttons, clock and power display.
- Robots move room to room along a path when you press M, walking with a simple leg swing.
- The scripted "Play night" sequence with a jumpscare at the end.

### Tier 3: nice to have

- Dash the delivery robot.
- Flickering lights, a slerp jumpscare camera, mouse picking of buttons.
- Sound effects from a free library, credited in the report.

## Milestones to the deadline

The deadline is December 18, 23:59 KST. Two members work in parallel after a shared engine base on the morning of December 16. Tier 1 is done by the end of December 17, so December 18 is for polish, the video and the report.

| When (KST) | Member A | Member B |
| --- | --- | --- |
| Dec 16, morning | Together: engine base from the better HW2 code: WebGL 2 shaders, cube/cylinder/sphere meshes, texture loader, multi-light Phong, scene-graph node class. Agree on file layout and Git workflow | (same) |
| Dec 16, afternoon | Office, hallways and doors geometry; office head-turn camera | Dining hall, stage and kitchen; 5 CCTV cameras and free-fly camera |
| Dec 16, evening | Chef Rollo rig and idle animation | Pepper rig and idle animation |
| Dec 17, morning | Door animation, door spotlights | Framebuffer render-to-texture for the monitor |
| Dec 17, afternoon | Power meter, blackout and glowing eyes; desk fan | Static and scanline shader; control panel and clock |
| Dec 17, evening | Room-to-room movement (M key) | Scripted "Play night" sequence. Tier 1 and 2 done |
| Dec 18, until 15:00 | Bug fixes, material tuning, code freeze | Bug fixes, Tier 3 only if all else works, code freeze |
| Dec 18, 15:00 to 20:00 | Record own feature segment and narration | Edit the video: intro, 7 requirements, both free features, gameplay |
| Dec 18, 20:00 to 23:00 | Report sections for own work and AI usage | Report sections for own work, ZIP with README.md, submit by 23:00 |

Take screenshots and log AI use as you go. The report is worth 40 points, and the team questionnaire checks that the work was split evenly.

## Risks and open questions

### Risks

| Risk | Fallback |
| --- | --- |
| Time: 3 days is short | Cut to Tier 1; skip the scripted night and show each feature by key |
| Horror needs darkness, but the grader must see textures and lighting | Debug key that raises ambient light; show lit views in the requirements part of the video |
| Render-to-texture eats a day | Show CCTV as a full-screen camera switch instead (still meets requirement 6) |
| AI-written code the grader thinks you can't explain | Grow the HW1 and HW2 code step by step and log each AI use for the report |

### Decided

- Team of 2, WebGL 2, pizzeria theme, no downloaded models, deadline in Korea time.
- Sandbox demo instead of a full game loop. Robot names: Rollo (chef), Pepper (singer), Dash (delivery bot).

### Open questions

- [ ] Which member takes which free feature (doors and power, or CCTV render-to-texture)?
- [ ] Whose HW2 code becomes the engine base? Share both HW1 and HW2 so the plan can point to exact files.
- [ ] Is the pizzeria name Mozzarella Moon OK?
- [ ] Where will the code live: a shared GitHub repo, or a folder on one laptop?
