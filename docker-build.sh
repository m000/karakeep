#!/bin/bash
# Build the all-in-one image with the custom prompt add-ons.
#
# The version comes from the release tag the branch is built on, e.g.
# v0.36.0 -> karakeep:0.36.0-cp. Set VERSION to override it.
set -euo pipefail
cd "$(dirname "$0")"
export BUILDKIT_PROGRESS=plain

VERSION=${VERSION:-$(git describe --tags --abbrev=0 --match 'v[0-9]*' | sed 's/^v//')-cp}

docker build -f docker/Dockerfile --target aio \
  --build-arg SERVER_VERSION="$VERSION" \
  -t "karakeep:$VERSION" .
