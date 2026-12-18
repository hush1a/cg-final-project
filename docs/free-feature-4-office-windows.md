# Free feature 4: office windows with transparent glass

Draft text for report section 4 ("Individual free features"). Replace the owner line with the member's name.

**Owner:** _(member 2 name)_

## What it does

Each side wall of the office has a window next to the door, with a frame and a pane of glass. Through it the player sees the hallway outside.

- The hallway is dark until that side's door light is switched on (**Z** / **C**, or the light button on the wall). Then a robot standing at the window becomes visible through the glass. This makes the window part of the night-shift routine: check the window, check the door.
- The glass is see-through when looked at straight on and turns more mirror-like at a shallow angle, like real glass (the Fresnel effect). It also shows bright highlights from the lights.
- Robots behind the glass can still be clicked with the mouse (feature 3), because the pane is skipped by picking.

## How it works

| Part | Where | Idea |
| --- | --- | --- |
| Hole in the wall | `wallSegments()` and `officeGaps` in `src/world.js` | A wall is built from boxes around its gaps. A gap is `[start, end, bottom, top]`: a door gap starts at the floor, a window gap (`WIN_Z0..WIN_Z1`, `WIN_Y0..WIN_Y1`) leaves a sill below and a lintel above. |
| Frame and pane | `src/world.js` ("Window beside the door") | Four dark-steel bars, a cross bar and one quad of `glass` material, rotated to face along the x axis. The glass material in `src/scene.js` has alpha 0.16, a light blue tint and a high shininess (140). |
| Draw order | `renderScene()` in `src/main.js` | Opaque objects are drawn first. Transparent objects are drawn after them, sorted by distance from the camera, far to near, so each pane blends over everything already behind it. |
| Alpha blending (output merger) | `renderScene()` | `gl.blendFunc(SRC_ALPHA, ONE_MINUS_SRC_ALPHA)`, so `result = src * a + dst * (1 - a)`. Depth testing stays on (glass behind a wall is hidden) but depth writing is off (`gl.depthMask(false)`), so the glass never hides what is behind it. Back-face culling is turned off, so the pane is visible from both sides. |
| Fresnel effect | `phongFS` in `src/shaders.js` | For glass the alpha depends on the view angle, using Schlick's approximation `F = F0 + (1 - F0)(1 - N·V)^5` with `F0 = 0.04` (glass). Then `alpha = mix(0.16, 0.9, F)`: about 0.19 when looked at straight on, up to 0.9 at a grazing angle. A bright specular highlight raises alpha too, so highlights stay visible on clear glass. Because culling is off, the normal is flipped on back faces (`gl_FrontFacing`) so both sides are lit correctly. |
| Light zones | `src/main.js` (zone set-up after the draw lists, `computeLights()`), `phongFS` | The renderer has no shadows, so without care the office desk lamp would light the robot in the hallway through the wall and the window, and the door light would be pointless. Every object gets a zone once at start-up from the centre of its bounding box (`world.inOffice()`): 1 = office, 2 = outside. Each light has a zone too: 0 lights everything, 1 (the desk lamp) lights only the office. The fragment shader skips a light whose zone does not match the object's. This is "light linking", a common real-time trick when shadows are not available. |

## Concepts used

Ch.10 output merger (alpha blending, depth test vs depth write, draw order of transparent objects), Ch.09 lighting (Phong specular, plus the Fresnel term for glass), culling and front-facing tests, building geometry with openings from boxes.

## How to show it in the demo video

1. In the office, hold **A** to look at the west wall: the window is next to the door, the hallway behind it is dark.
2. Select Rollo and press **M** until he stops at the window (waypoint 5). He cannot be seen yet.
3. Press **Z**: the hallway light comes on and Rollo shows up through the glass, with the light's highlight on the pane.
4. Press **F** for the free-fly camera and walk past the window at a shallow angle: the glass turns from clear to mirror-like.
