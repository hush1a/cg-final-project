# Free feature 2: CCTV monitor rendered to a texture

Draft text for report section 4 ("Individual free features"). Replace the owner line with the member's name.

**Owner:** _(member 1 name)_

## What it does

The desk monitor in the office shows a live picture from one of five security cameras around the pizzeria. The picture looks like an old CCTV screen: green tint, scanlines, noise, a dark border and a tearing band that drifts down the screen.

- **1 to 5** select the camera: CAM 1 STAGE, CAM 2 DINING, CAM 3 KITCHEN, CAM 4 WEST HALL, CAM 5 EAST HALL. The camera name is shown at the top right.
- **Space** (or clicking the monitor) raises the monitor to full screen and puts it down again.
- Switching cameras or raising the monitor gives a short burst of static, which then fades.
- The picture is live: robots that walk or are posed with the arrow keys move on the monitor at the same time.
- At 0% power the monitor goes black.

## How it works

| Part | Where | Idea |
| --- | --- | --- |
| Render target | `GFX.renderTarget()` in `src/gfx.js` | An off-screen framebuffer: a 512 × 384 RGBA texture as the colour attachment and a 24-bit depth renderbuffer as the depth attachment. The framebuffer status is checked once at start-up. |
| Pass 1: camera view into the texture | `frame()` in `src/main.js` ("CCTV pass") | Bind the framebuffer, set the viewport to 512 × 384, clear, and draw the whole scene with `renderScene()` from the selected camera. The camera's view matrix is `lookAt(eye, target, up)` with the eye and target from `world.cameras` in `src/world.js`. The projection is a 68 degree, 4:3 perspective. The ambient light is raised a little (0.16) for a night-vision look. |
| Pass 2: main view | `frame()` | Bind the default framebuffer (the canvas) and draw the scene again from the player's eye. The monitor's screen is a quad that samples the texture from pass 1. |
| No feedback loop | `renderScene(..., inFeed)` | The screen quad is skipped while drawing pass 1, because a texture cannot be read while it is being written to. The hover highlight is also skipped in pass 1. |
| CRT screen shader | `screenFS` in `src/shaders.js` | Works on the texture coordinates of the feed. A thin band moving with time shifts `uv.x` (tearing). The colour is mixed toward its luminance `0.299 R + 0.587 G + 0.114 B` times a green tint, multiplied by `0.78 + 0.22 sin(900 v)` (scanlines), mixed with a hash-based noise value (static, `uStatic`), and darkened toward the edges by `1 - 1.6 |uv - 0.5|^2` (vignette). |
| Full-screen view | `drawFullscreenFeed()` in `src/main.js`, `screenVS` | The same texture drawn on a quad straight in clip space (no view or projection matrix), with depth test off. `uFullScale` keeps the 4:3 picture letterboxed on any window shape. |
| Static after switching | `actions.cam()`, `actions.monitor()`, `update()` | Switching sets `staticAmt` to 1 (or 0.6 for the monitor) and it falls by 2.5 per second. |

## Concepts used

Render to texture (framebuffer object, colour texture and depth renderbuffer, two render passes), Ch.05 view and projection matrices (`lookAt`, perspective with its own aspect ratio), fragment-shader image effects (luminance, scanlines, noise, vignette).

## How to show it in the demo video

1. Press **1** to **5** to flip through the cameras on the desk monitor; each switch has a burst of static.
2. Press **Space** for the full-screen view.
3. With Rollo selected, press **M** a few times: Rollo walks through the camera views live.
4. Press **Space** again to put the monitor down.
