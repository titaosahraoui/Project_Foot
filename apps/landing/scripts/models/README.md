# Building the 3D people

These scripts make everything in `public/models/`. Run them only to change a face, a clip, the kit or the crowd: the results are committed. Sources and licences are in `public/models/CREDITS.md`.

| Script             | Makes                                                                     |
| ------------------ | ------------------------------------------------------------------------- |
| `fetch.sh`         | The source avatars and motion capture, about 30 files                     |
| `kit.py`           | `kit-color.webp`, `kit-mask.webp`, `kit-normal.webp`, `heads.webp`        |
| `build_players.py` | `players.glb` (one body, seven heads, 22 bones, the clips) and a `.blend` |
| `build_crowd.py`   | `crowd.glb` (a man and a woman, near and far versions, four poses)        |

They need Python 3.11 with `bpy==4.5.18`, `numpy` and `pillow`, and Windows for the Arial Bold font on the shirts. Work in a folder outside the repo:

```bash
T=<work folder>; M=apps/landing/scripts/models
bash $M/fetch.sh $T/src
python -I $M/kit.py $T/src apps/landing/public/models
python -I $M/build_players.py $T/src $T/players_raw.glb
python -I $M/build_crowd.py $T/src $T/players_raw.blend $T/crowd_raw.glb
for n in players crowd; do
  npx @gltf-transform/cli@4 meshopt $T/${n}_raw.glb apps/landing/public/models/$n.glb --level high --quantization-volume scene
done
```

The same sources give the same files, byte for byte.
