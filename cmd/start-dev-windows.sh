#!/usr/bin/env bash

# Stop on first error
set -e

echo "🚀 Starting build & launcher setup..."

##########################
# 1️⃣ Ensure NVM exists (Linux/macOS only)
##########################
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

if ! command -v nvm >/dev/null 2>&1; then
    echo "❌ nvm not found"
    echo "🔧 Installing nvm..."
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash

    export NVM_DIR="$HOME/.nvm"
    [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

    echo "✔️ nvm installed"
else
    echo "♻️  nvm already exists"
fi

##########################
# 2️⃣ Ensure Node v22
##########################
if ! nvm ls 22 >/dev/null 2>&1; then
    echo "⬇️  Installing Node.js v22..."
    nvm install 22
else
    echo "♻️  Node.js v22 already installed"
fi

nvm use 22

##########################
# 3️⃣ Ensure pnpm
##########################
if ! command -v pnpm >/dev/null 2>&1; then
    echo "❌ pnpm not found"
    echo "📦 Installing pnpm..."
    npm install -g pnpm
    echo "✔️ pnpm installed"
else
    echo "♻️  pnpm already exists"
fi

##########################
# 4️⃣ Install & Build
##########################
echo "🏗️  Installing dependencies..."
pnpm install
pnpm rebuild

echo "🏗️  Building project..."
pnpm build

##########################
# 5️⃣ Create Windows .bat launcher ON DESKTOP pointing to project
##########################

echo "🖊️  Creating Windows .bat launcher on Desktop"

# Convert current project path to Windows-style path
PROJECT_DIR_UNIX=$(pwd)
PROJECT_DIR_WIN=$(echo "$PROJECT_DIR_UNIX" | sed 's|/c/|C:\\|' | sed 's|/|\\|g')

# Windows Desktop location
WIN_USERPROFILE="$USERPROFILE"
WIN_DESKTOP="$WIN_USERPROFILE\\Desktop"
WIN_LAUNCHER="$WIN_DESKTOP\\run_reader.bat"

cat >"$WIN_LAUNCHER" <<EOF
@echo off
REM --------------------------------------------
REM Windows launcher for reader-acr1252
REM --------------------------------------------

REM If using nvm-windows:
REM call %USERPROFILE%\\.nvm\\nvm.exe use 22

REM Change to the real project folder
cd /d "$PROJECT_DIR_WIN"

echo Running reader...
node dist\\index.js

pause
EOF

echo "✅ Windows .bat launcher created at: $WIN_LAUNCHER"

echo "🎉 All done! 🚀 Double-click 'run_reader.bat' on your Desktop to run it."
