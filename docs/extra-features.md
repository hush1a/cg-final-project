# Extra features (beyond the two required free features)

Draft notes for the report. They can be listed as extra work, or one of them can replace a free feature.

## Mouse picking (Ch.12, on-screen object manipulation)

Click a wall button to open or close a door or switch a door light, click any robot part to select that robot and the joint the part hangs from (then rotate it with the arrow keys), or click the desk monitor to raise the CCTV view. Hovering highlights the target and shows its name at the top right.

How it works (`src/main.js`, section "Mouse: free-fly look (drag) and picking (click)"):

1. The mouse position becomes normalized device coordinates: x and y in [-1, 1].
2. The inverse of `projection * view` turns the points (x, y, -1) and (x, y, 1) into world-space points on the near and far planes. This is the pick ray.
3. For every object, both points are moved into the object's local space with the inverse of its world matrix. There the mesh's bounding box is axis aligned, so a slab test gives the hit parameter t.
4. Affine transforms keep t, so the smallest t over all objects is the nearest hit. Walls in front block clicks; the glass is skipped, so a robot can be clicked through the window.
5. Each robot part is tagged with the nearest `Joint` above it in the hierarchy, which is what gets selected.

## Office windows with transparent glass (Ch.10, output merger)

Each office wall has a window beside the door (`src/world.js`: the wall builder leaves a gap with a sill, plus a frame and a pane). The glass material has alpha 0.16 and is drawn after all opaque objects (`renderScene` in `src/main.js`):

- blending on: `result = src * alpha + dst * (1 - alpha)`
- depth test on but depth writes off, so the glass never hides what is behind it
- panes sorted far to near, back-face culling off so a pane is visible from both sides

The pane is very shiny (Phong shininess 140), so it picks up highlights from the lights.

## Hallway lights flicker as the power drops

`hallFlicker()` in `src/main.js`. Above 50% power the hallway lights are steady. Below that, `amount = (50 - power) / 50` grows to 1. Fourteen times a second a pseudo-random number decides whether the tube cuts out (more likely as `amount` grows); otherwise the light dims and buzzes with a fast sine. The factor scales both the hallway point light and the emissive lamp fixture.

## Light zones

The renderer has no shadows, so the office desk lamp used to light the robots in the hallway through the walls and the window. Each light now has a zone: 0 lights everything, 1 lights only objects in the office (the desk lamp). Every object gets its zone once at start-up from the centre of its bounding box (`world.inOffice`), and the fragment shader skips lights from other zones. This "light linking" is a common trick in real-time rendering when shadows are not available.
