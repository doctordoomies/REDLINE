#!/bin/sh
# Usage: sh tools/pack-road.sh /path/to/asphalt_01_1k_jpg_directory
# Pack signed slopes around 0.5 and put fine aggregate in green (WebP luma).
set -eu
src=${1:?directory of 1k JPG maps}
out=$(dirname "$0")/..
if test -d "$out/dist"; then out="$out/dist"; fi
convert \( "$src/asphalt_01_nor_gl_1k.jpg" -resize 512x512 -channel R -separate +channel -level 28%,72% \) \
        \( "$src/asphalt_01_diff_1k.jpg" -resize 512x512 -grayscale Rec709Luma -level 23%,41% \) \
        \( "$src/asphalt_01_nor_gl_1k.jpg" -resize 512x512 -channel G -separate +channel -level 28%,72% \) \
        -set colorspace sRGB -combine -quality 84 "$out/asphalt.webp"
