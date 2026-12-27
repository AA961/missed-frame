#!/bin/sh
# Downloads the CC0 source data of the classic fighter from the MakeHuman project into a folder.
# Run with: sh build/fighter/fetch.sh <folder>
set -e
base=https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data
mkdir -p "$1"
for file in 3dobjs/base.obj rigs/default.mhskel rigs/default_weights.mhw \
  targets/macrodetails/caucasian-male-young.target targets/macrodetails/asian-male-young.target \
  targets/macrodetails/universal-male-young-maxmuscle-averageweight.target targets/macrodetails/universal-male-young-maxmuscle-minweight.target \
  targets/macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions.target targets/torso/torso-vshape-incr.target \
  targets/torso/torso-muscle-pectoral-incr.target targets/torso/torso-muscle-dorsi-incr.target targets/stomach/stomach-tone-incr.target \
  targets/neck/neck-scale-horiz-incr.target targets/neck/neck-scale-depth-incr.target targets/head/head-square.target \
  targets/head/head-scale-horiz-decr.target targets/chin/chin-width-incr.target targets/chin/chin-prominent-incr.target \
  targets/chin/chin-bones-incr.target targets/eyebrows/eyebrows-angle-down.target targets/eyebrows/eyebrows-trans-down.target \
  targets/eyebrows/eyebrows-trans-forward.target targets/armslegs/l-hand-scale-incr.target targets/armslegs/r-hand-scale-incr.target \
  targets/armslegs/l-upperarm-muscle-incr.target targets/armslegs/r-upperarm-muscle-incr.target targets/armslegs/l-upperarm-shoulder-muscle-incr.target \
  targets/armslegs/r-upperarm-shoulder-muscle-incr.target targets/armslegs/l-lowerarm-muscle-incr.target targets/armslegs/r-lowerarm-muscle-incr.target \
  targets/expression/units/caucasian/eyebrows-left-down.target targets/expression/units/caucasian/eyebrows-right-down.target; do
  name=$(basename "$file")
  [ -f "$1/$name" ] || curl -fsS -m 60 -o "$1/$name" "$base/$file"
done
echo "ready"
