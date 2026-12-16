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

## Sound (Web Audio API)

`src/audio.js`. Every sound is synthesized at run time from two building blocks, so there are no audio files and no licenses to credit:

- `noise()`: looped white noise, through a biquad filter (low-pass, band-pass or high-pass, optionally sweeping), shaped by a gain envelope.
- `tone()`: an oscillator (sine, square, sawtooth or triangle) with an optional pitch sweep and the same kind of envelope.

| Event | Recipe |
| --- | --- |
| Door closes | Filtered noise sweeping down, a low sine thump falling from 85 to 32 Hz, a band-passed metal rattle |
| Door opens | Ten short high-passed clicks (shutter slats) plus a rising band-passed rush |
| Door light | Switch click, square-wave tick, a 95 Hz buzz when the tube strikes |
| Camera switch, monitor | High-passed static burst, a short beep or sweep |
| Power out / back | Sawtooth falling from 190 to 24 Hz with noise and a thump / a rising sweep |
| Footsteps | One per footfall while a robot walks: Rollo a metal thud, Pepper a soft whir. Louder when closer, panned left or right with `StereoPannerNode`, muffled when a wall or a closed door is in the way |
| Ambient | Brown-noise room tone and fan; a 100 Hz hum while a door light is on that follows the flicker; a crackle every time the hallway light cuts out; a low drone that fades in below 25% power |
| Joint control | Servo whine while the arrow keys rotate a joint |

All sounds go through one master gain (the mute switch, key K) and a compressor, so overlapping sounds do not clip. Browsers only start audio after a user gesture, so `SFX.unlock()` runs on the first key press or click and every sound before that is ignored.
