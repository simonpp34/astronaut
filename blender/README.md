# Blender sources

The ship's outside (`models/astra-hull.glb`) and the crew's spacesuit (`models/suit-astra.glb`) are built by these scripts.
Run them with Blender 4.0 or newer, headless, giving the output file after `--`:

    blender -b --factory-startup -P astra-ship.py -- ../models/astra-hull.glb
    blender -b --factory-startup -P astra-suit.py -- ../models/suit-astra.glb

The ship is built to the game's exact measurements, so the cabin, collisions and airlock line up.
In the suit, parts whose material is named `accent` take each player's colour, and `glow_accent` lights up in it.
