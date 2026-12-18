#!/usr/bin/env bash
# The canonical guides use GitHub pipe tables and literal shell syntax.
exec pandoc "$@" --from=gfm-raw_html-emoji --wrap=none --no-highlight --preserve-tabs
