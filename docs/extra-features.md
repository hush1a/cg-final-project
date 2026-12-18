# Extra features (beyond the free features)

Draft notes for the report: extra work on top of the four free features.

Mouse picking is free feature 3 (`free-feature-3-mouse-picking.md`). The office windows with transparent glass and the light zones are free feature 4 (`free-feature-4-office-windows.md`).

## Hallway lights flicker as the power drops

`hallFlicker()` in `src/main.js`. Above 50% power the hallway lights are steady. Below that, `amount = (50 - power) / 50` grows to 1. Fourteen times a second a pseudo-random number decides whether the tube cuts out (more likely as `amount` grows); otherwise the light dims and buzzes with a fast sine. The factor scales both the hallway point light and the emissive lamp fixture.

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

## Title card

`index.html` (`#intro`) and `closeIntro()` in `src/main.js`. The page opens with the project name over the live, dimmed office view, which gives the demo video its intro shot. The first key press or click only closes it (it is not passed on as an action) and also unlocks the sound. While it is up, the clock and the power meter wait. A debug hash in the URL skips it, unless the hash has `intro=1`.
