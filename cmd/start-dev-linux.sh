#!/bin/bash

# Always run from your project directory
cd "$(pwd)"

echo "Running pnpm start:dev..."
pnpm start:dev

echo
read -p "Press Enter to continue..."
