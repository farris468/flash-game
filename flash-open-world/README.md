# Flash Open World

A browser-playable 3D open-world Flash game deployed on Vercel.

## Play
https://flash-open-world-farrismureithi-6077.vercel.app

## Controls
- WASD / arrow keys: move
- Shift: Speed Force boost
- Space: jump
- Mouse: look around
- Touch controls are available on mobile

## Models
The deployment uses the supplied original `city_pack_7.glb` and `the_flash.glb` files. The city asset is loaded unchanged. The Flash character is rigged procedurally at runtime so the supplied static model can move.

The Vercel deployment is the live playable build. A repository sync workflow copies its deployed files into `flash-open-world/` on this branch.
