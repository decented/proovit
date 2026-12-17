#!/usr/bin/env bash
# Build sculpted models with Blender:  bash art/build.sh animals.py [names...]
here="$(cd "$(dirname "$0")" && pwd)"; game="$(dirname "$here")"; script="$1"; shift
blender=(blender); command -v blender >/dev/null || blender=(flatpak run "--filesystem=$game" org.blender.Blender)
PYTHONDONTWRITEBYTECODE=1 "${blender[@]}" -b -t 2 --factory-startup --python-expr "import sys; sys.path.insert(0, '$here'); sys.dont_write_bytecode = True; exec(compile(open('$here/$script').read(), '$here/$script', 'exec'))" -- "$@" 2>&1 | grep -vE "^$|^Blender |quit$"
