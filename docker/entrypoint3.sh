#!/bin/sh
set -e

pcscd --foreground &

tail -f /dev/null
