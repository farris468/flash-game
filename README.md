# THE FLASH: SPEED FORCE

A browser-based 3D endless runner built with Three.js and Vite.

## Supplied 3D assets

- `public/models/city_pack_7.glb` — the exact city GLB supplied for this project; loaded into the game scene.
- `public/models/the_flash.glb` — the exact Flash GLB supplied for this project; used as the playable character.

The supplied Flash GLB contains no embedded animation clips or skeletal rig. The game therefore animates the supplied 3D model procedurally (sprint bob, forward lean, banking, squash/slide, and Speed Force trails) rather than substituting a different character model.

## Run locally

```bash
npm install
npm run dev
```

## Deploy to Vercel

Vercel build command: `npm run build`; output directory: `dist`.
The GLB files are served from `/models/` and must be present under `public/models/`.

## Controls

- Left / Right arrows or A / D: change lanes
- Space / Up arrow / W: jump
- Down arrow / S: slide
- Mobile: swipe left/right/up/down
