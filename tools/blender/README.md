# Backstage fighter rig

Comedy Combat II renders the selected fighters with Three.js. Blender is an offline authoring tool. A player or contributor running the game needs only the checked-in JavaScript. The arcade library uses lightweight WebP previews.

## Editing

The Blender scene contains a training mannequin with a 16-bone armature and a weighted jersey. Play frames 1–25 for a jab and 31–55 for a front kick. The timeline marks contact at 13 and 43. This is a pose reference. The rig includes the hand sculpt. Faces, skates, sleeves, shoes and outfit details come from the game at runtime.

Change joint rotations in Pose Mode and insert rotation keys. Maintain the Jersey object's ring topology and the three normalized vertex groups. The exporter samples every frame and writes the left wrist and ankle paths, shoulder travel, waist lift and the rest surface with skin weights. Keep the object and bone names stable. Export from an edited copy with the project root as the working directory.

```powershell
& $blender --background .cache/mocap/Fighter.blend --python-exit-code 1 --python tools/blender/export.py
```

The limbs and neck on the mannequin are fused muscle sculpts. `tools/blender/anatomy.py` builds each one from overlapping muscle volumes with a voxel remesh, binds it to its bone and writes `public/combat2/anatomy.js`: the outline of 13 rings along each bone, relative to the ring's mean radius. `rig.js` applies that outline to the costume's own radii, at full strength on skin and softly under cloth, and carries it across knees and elbows. Edit the volume table and re-run it on the shipped scene:

```powershell
& $blender --background --factory-startup -t 3 assets/rig/Fighter.blend --python-exit-code 1 --python tools/blender/anatomy.py
```

`public/combat2/wardrobe.js` fits the garment to each costume, blends the captured paths with the guard and aligns the strike to the server's impact tick. The other limbs use inverse kinematics. Character expressions come from morph targets on the approved portrait surface. Test from the game camera on both sides. The back of the head only has silhouette and sampled hair colour.

## Hand sculpt

The build runs `tools/blender/hand.py` after the limb sculpt. It fuses the curled fingers, thumb and palm, fits both wrists on the rig, and exports geometry, glove regions and shading to `public/combat2/hand.js`. Run the script by itself with Blender in background mode on a copy of the rig to adjust the hands. Check both the guard and punch with each hand facing the camera.

## Rebuilding the reference scene

Use Blender 5.2, Python with NumPy and c3d 0.6.0, and the commands below from the project root. This replaces the scratch scene and regenerates `public/combat2/tailoring.js`. Save custom edits elsewhere first.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
New-Item -ItemType Directory -Force .cache/mocap
foreach ($clip in '13','09') {
  curl.exe -fsSL "https://mocap.cs.cmu.edu/subjects/144/144_$clip.c3d" -o ".cache/mocap/$clip.c3d"
}
python tools/blender/capture.py
& $blender --background --factory-startup -t 3 --python-exit-code 1 --python tools/blender/build.py
```

Run `npm test` and `npm run test:duel`. After reviewing both poses, `npm run export:cast` writes pose sheets only. The 24 tiles include walk, strike, special and knockdown frames. The last two rows use a wider view for long kicks and falls. Selection illustrations stay separate. Run `node scripts/check-home.mjs --build` to update thumbnails. These last two commands replace local artwork. Use them in an asset checkout only.

## Motion credits

The data used in this project was obtained from [mocap.cs.cmu.edu](https://mocap.cs.cmu.edu/).
The database was created with funding from NSF EIA-0196217.

The tracks are retargeted gameplay curves derived from brief sections of [CMU subject 144](https://mocap.cs.cmu.edu/search.php?subjectnumber=144), trials 13 and 09. Keep the raw marker recordings and intermediate samples outside the repository. CMU permits inclusion in products and prohibits direct resale of its data, including converted data.

## Wallet Whiplash

Run `blender --background --factory-startup --python-exit-code 1 --python tools/blender/wallet.py` from the repository root to bake the folded wallet, swivel and link meshes into `public/combat2/wallet-bake.js`. The prop uses its own scene. The arena and close-up camera share the same geometry. To inspect the move, pick Big Jay in Comedy Combat and choose Preview Wallet Whiplash. The cut-in follows the duel clock and respects reduced motion.
