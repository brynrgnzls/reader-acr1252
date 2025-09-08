WIN_PATH="$(pwd | sed -E 's|^/([a-z])/|\U\1:/|' | sed 's|/|\\|g')"

cat <<EOF > "$HOME/Desktop/reader-acr1252.bat"
@echo off
cd /d "$WIN_PATH"
echo Running pnpm start:dev...
npx pnpm start:dev

echo.
pause
EOF
