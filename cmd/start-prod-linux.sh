#!/usr/bin/env bash

# Stop on first error and treat unset vars as errors
set -eu

echo "🚀 Starting build & launcher setup for Debian/Linux..."

##########################
# 1️⃣ Ensure NVM exists
##########################
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

if ! command -v nvm >/dev/null 2>&1; then
    echo "❌ nvm not found"
    echo "🔧 Installing nvm..."
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash

    # Reload nvm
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
    echo "♻️ pnpm already exists"
fi

##########################
# 4️⃣ Ensure required system packages
##########################
echo "🔍 Checking for required system packages: build-essential, libpcsclite1, libpcsclite-dev, pcscd"

MISSING_PACKAGES=()

# build-essential for node-gyp (make, gcc, g++)
if ! dpkg -s build-essential >/dev/null 2>&1; then
  MISSING_PACKAGES+=("build-essential")
fi

# PCSCLite runtime
if ! dpkg -s libpcsclite1 >/dev/null 2>&1; then
  MISSING_PACKAGES+=("libpcsclite1")
fi

# PCSCLite dev headers
if ! dpkg -s libpcsclite-dev >/dev/null 2>&1; then
  MISSING_PACKAGES+=("libpcsclite-dev")
fi

# PC/SC Daemon
if ! dpkg -s pcscd >/dev/null 2>&1; then
  MISSING_PACKAGES+=("pcscd")
fi

if [ "${#MISSING_PACKAGES[@]}" -gt 0 ]; then
  echo "⬇️  Installing missing system packages: ${MISSING_PACKAGES[*]}"
  sudo apt-get update
  sudo apt-get install -y "${MISSING_PACKAGES[@]}"
else
  echo "♻️  All required system packages already installed"
fi

# Ensure pcscd is enabled and started at boot
echo "🔄 Enabling and starting pcscd service..."
sudo systemctl enable pcscd
sudo systemctl start pcscd

##########################
# 5️⃣ Install & Build Node project
##########################
echo "🏗️  Installing dependencies with pnpm..."
pnpm install
pnpm rebuild

echo "🏗️  Building project..."
pnpm build

##########################
# 6️⃣ Create Desktop Launcher
##########################
echo "🖊️  Creating Linux .sh launcher on Desktop..."

PROJECT_DIR=$(pwd)
DESKTOP_DIR=$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")
LAUNCHER="$DESKTOP_DIR/run_reader.sh"

cat >"$LAUNCHER" <<EOF
#!/usr/bin/env bash
set -eu
# --------------------------------------------
# Linux launcher for reader-acr1252
# --------------------------------------------

# Load nvm (if available)
export NVM_DIR="\$HOME/.nvm"
[ -s "\$NVM_DIR/nvm.sh" ] && \. "\$NVM_DIR/nvm.sh"

nvm use 22

# Ensure pcscd service is running
echo "🔄 Starting pcscd service..."
sudo systemctl start pcscd

# Change to project dir
cd "$PROJECT_DIR"

echo "Running reader..."
node dist/index.js
EOF

chmod +x "$LAUNCHER"

echo "✅ Linux launcher created at: $LAUNCHER"
