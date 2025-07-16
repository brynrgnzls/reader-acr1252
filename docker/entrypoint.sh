#!/bin/sh
set -e

# Start pcscd in the background
pcscd --foreground &

# Replace shell with your Node process so it becomes PID 1
exec node dist/index.js
