# Free feature 3: mouse picking (ray casting)

Draft text for report section 4 ("Individual free features"). Replace the owner line with the member's name.

**Owner:** _(member 2 name)_

## What it does

The player can click objects in the 3D scene instead of using keys.

- **Wall buttons:** clicking the door button opens or closes that door, and clicking the light button switches that door light. This works the same as Q / E / Z / C.
- **Robots:** clicking any part of Rollo or Pepper selects that robot and the joint the part hangs from. For example, clicking Rollo's forearm selects his elbow. The arrow keys then rotate that joint. Robots can be clicked through the office window glass.
- **Desk monitor:** clicking the monitor raises the full-screen CCTV view, and clicking the feed puts it down again.
- **Hover feedback:** whatever is under the mouse glows a little brighter, the cursor becomes a hand, and its name is shown at the top right (for example "Click: Rollo › Pin arm elbow").

## How it works

All code is in `src/main.js`, section "Mouse: free-fly look (drag) and picking (click)". The bounding boxes come from `GFX.Mesh` in `src/gfx.js`.

| Step | Where | Idea |
| --- | --- | --- |
| 1. Mouse to NDC | `pickAt()` | `x = 2 (mx / width) - 1`, `y = 1 - 2 (my / height)`. The screen's y axis points down and NDC's points up, so y is flipped. |
| 2. Pick ray in world space | `pickAt()` | `invVP = inverse(projection * view)` of the frame that was just drawn. The NDC points `(x, y, -1)` (near plane) and `(x, y, 1)` (far plane) are multiplied by `invVP` and divided by w (`vec3.transformMat4` does the divide). The segment between them is the ray under the mouse. |
| 3. Ray to object space | `pickAt()` | For each object the two end points are multiplied by `inverse(node.world)`. In its own local space every mesh has an axis-aligned bounding box (min / max of its vertex positions, computed once in `GFX.Mesh`). A rotated, scaled box in the world becomes a simple box test this way. |
| 4. Slab test | `rayBox()` | For each axis the ray enters and leaves the slab `min ≤ p ≤ max` at `t1 = (min - o) / d` and `t2 = (max - o) / d`. The ray hits the box if the largest entry is smaller than the smallest exit (`tmin ≤ tmax`), with t kept in [0, 1]. |
| 5. Nearest hit | `pickAt()` | An affine transform maps a line to a line and keeps the parameter t, so t from different objects can be compared directly. The smallest t wins, so a wall in front of a button blocks the click. Invisible nodes (a fully rolled-up shutter) are skipped. Glass panes are not in the target list, so a click passes through the window to the robot behind it. |
| 6. Joint lookup | start-up loop before `pickAt()` | Each robot mesh is tagged once with the nearest `Joint` above it in the scene graph (a recursive walk from the robot's root). A click therefore selects the joint that actually moves the clicked part. |
| 7. Click vs drag | `mousedown` / `mouseup` listeners | The mouse movement while a button is held is added up. Under 6 pixels it counts as a click; more than that is a drag, which turns the free-fly camera instead. |
| 8. Highlight | `updateHover()`, `isHovered()`, `renderScene()` | Every frame the object under the mouse is picked again. For a robot, all parts of the same joint are highlighted together by adding 0.22 to their emissive colour in the Phong shader. |

### Limits

The test uses each mesh's bounding box, not its triangles. For boxes this is exact. For spheres and cylinders the box is a little larger than the shape, which is fine for parts this small.

## Why it is not double-counted

Requirement 3 is keyboard interaction and requirement 6 is camera control. This feature is a separate technique: it inverts the projection and view transforms to go from a 2D screen point back into 3D, and it intersects a ray with objects in their local spaces. Every action that can be clicked also has a key, so requirements 3 and 7 stay independent.

## Concepts used

Ch.12 picking (screen to world unprojection, ray casting, ray-AABB intersection). Ch.04 and Ch.05 inverse transforms (inverse of the view-projection matrix, inverse of each world matrix, perspective divide). Scene-graph traversal to map a mesh to its joint.

## How to show it in the demo video

1. In the office, move the mouse over the west wall panel: the button glows and the top right shows "Click: west door button". Click it: the shutter rolls down. Click the light button next to it.
2. Press **M** with Rollo selected until he stands at the west window. Hover over his forearm through the glass and click it: the HUD shows his elbow joint as selected. Press the arrow keys to bend it.
3. Click the desk monitor: the CCTV view opens. Click again to put it down.
