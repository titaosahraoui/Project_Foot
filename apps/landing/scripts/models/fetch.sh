#!/usr/bin/env bash
# Downloads the source avatars, clips and motion capture that the build scripts read.
# Usage: bash fetch.sh <downloads dir>
set -euo pipefail
OUT="$1"
ROCKETBOX=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets
CMU=https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master
mkdir -p "$OUT"/{avatars,heads,crowd,anims,cmu}

{
  # Bodies and heads of the sports avatars.
  for n in 02 03; do
    echo "$ROCKETBOX/Avatars/Professions/Sports_Male_$n/Export/Sports_Male_$n.fbx avatars/Sports_Male_$n.fbx"
  done
  echo "$ROCKETBOX/Avatars/Professions/Sports_Male_01/Textures/m021_head_color.tga avatars/m021_head_color.tga"
  echo "$ROCKETBOX/Avatars/Professions/Sports_Male_02/Textures/m301_head_color.tga avatars/m301_head_color.tga"
  for t in body_color body_normal head_color; do
    echo "$ROCKETBOX/Avatars/Professions/Sports_Male_03/Textures/m300_$t.tga avatars/m300_$t.tga"
  done
  # More heads, and the man in the crowd (Male_Adult_10).
  for a in 04:m006 07:m013 10:m024 12:m007 20:m027; do
    n=${a%%:*} m=${a##*:}
    echo "$ROCKETBOX/Avatars/Adults/Male_Adult_$n/Export/Male_Adult_$n.fbx heads/A${n}_Male_Adult_$n.fbx"
    echo "$ROCKETBOX/Avatars/Adults/Male_Adult_$n/Textures/${m}_head_color.tga heads/A${n}_${m}_head_color.tga"
  done
  echo "$ROCKETBOX/Avatars/Adults/Female_Adult_01/Export/Female_Adult_01.fbx crowd/Female_Adult_01.fbx"
  # Clips: the ones that travel, then the ones on the spot.
  for a in m_walk_neutral m_run_slow_01 m_run_neutral m_run_fast_01 m_run_stop; do
    echo "$ROCKETBOX/Animations/all_animations_max_motextr_xy/$a.max.fbx anims/$a.fbx"
  done
  for a in m_idle_neutral_01 m_idle_shake_leg_01 m_sit_chair_idle_neutral_01 m_claphands_01 m_cheer_03 m_cheer_04 m_cheer_05; do
    echo "$ROCKETBOX/Animations/all_animations_max_motextr_static/$a.max.fbx anims/$a.fbx"
  done
  # Subject 10: "kick soccer ball".
  for a in 10_01 10_03; do echo "$CMU/data/010/$a.bvh cmu/$a.bvh"; done
} | xargs -P 8 -L 1 bash -c 'curl -sfL --retry 3 -o "$0/$2" "$1" || { echo "failed: $1" >&2; exit 1; }' "$OUT"
