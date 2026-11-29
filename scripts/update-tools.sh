#!/bin/bash
# --------------------------------------------------------------------------
# Upgrade the system tools Transcriber relies on for YouTube/audio work.
#
#   npm run update:tools
#
# Updates: yt-dlp, ffmpeg, deno (when available via the local package manager).
# Safe to re-run. Does not touch Node deps, Whisper, or the database.
# --------------------------------------------------------------------------
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

STALE_DAYS="${YTDLP_STALE_DAYS:-14}"

echo "YouTube Transcriber — Update tools"
echo "=================================="
echo ""

print_versions() {
  if command -v yt-dlp &>/dev/null; then
    echo "  yt-dlp:  $(yt-dlp --version 2>/dev/null || echo unknown)"
  else
    echo "  yt-dlp:  not found"
  fi
  if command -v ffmpeg &>/dev/null; then
    echo "  ffmpeg:  $(ffmpeg -version 2>/dev/null | head -1 | awk '{print $3}')"
  else
    echo "  ffmpeg:  not found"
  fi
  if command -v deno &>/dev/null; then
    echo "  deno:    $(deno --version 2>/dev/null | head -1 | awk '{print $2}')"
  else
    echo "  deno:    not found (optional; yt-dlp may need it for YouTube JS challenges)"
  fi
}

echo "Before:"
print_versions
echo ""

upgrade_brew() {
  if ! command -v brew &>/dev/null; then
    echo "❌ Homebrew not found. Install from https://brew.sh then re-run."
    return 1
  fi
  # Install missing first, then upgrade whatever is present.
  local pkgs=()
  for pkg in yt-dlp ffmpeg deno; do
    if brew list --formula "$pkg" &>/dev/null; then
      pkgs+=("$pkg")
    else
      echo "📦 Installing missing $pkg..."
      brew install "$pkg"
      pkgs+=("$pkg")
    fi
  done
  echo "📦 Upgrading ${pkgs[*]}..."
  brew upgrade "${pkgs[@]}" || true
}

upgrade_apt() {
  echo "📦 Updating apt package lists..."
  sudo apt-get update -qq
  local pkgs=()
  command -v yt-dlp &>/dev/null && pkgs+=(yt-dlp) || pkgs+=(yt-dlp)
  command -v ffmpeg &>/dev/null && pkgs+=(ffmpeg) || pkgs+=(ffmpeg)
  # deno is often not in distro repos; skip quietly if unavailable.
  echo "📦 Upgrading ${pkgs[*]}..."
  sudo apt-get install -y --only-upgrade "${pkgs[@]}" || sudo apt-get install -y "${pkgs[@]}"
  if ! command -v deno &>/dev/null; then
    echo "⚠️  deno not installed via apt. Install from https://deno.land if yt-dlp needs JS challenges."
  fi
}

upgrade_dnf() {
  echo "📦 Upgrading yt-dlp and ffmpeg via dnf..."
  sudo dnf install -y yt-dlp ffmpeg
}

upgrade_pacman() {
  echo "📦 Upgrading yt-dlp and ffmpeg via pacman..."
  sudo pacman -S --noconfirm yt-dlp ffmpeg
}

if [[ "${OSTYPE:-}" == darwin* ]]; then
  upgrade_brew
elif [[ "${OSTYPE:-}" == linux-gnu* ]]; then
  if command -v apt-get &>/dev/null; then
    upgrade_apt
  elif command -v dnf &>/dev/null; then
    upgrade_dnf
  elif command -v pacman &>/dev/null; then
    upgrade_pacman
  else
    echo "❌ No supported package manager found (apt/dnf/pacman/brew)."
    exit 1
  fi
else
  echo "❌ Unsupported OS. Install/upgrade yt-dlp, ffmpeg, and deno manually."
  exit 1
fi

echo ""
echo "After:"
print_versions
echo ""

# Soft staleness hint for yt-dlp (version stamp is YYYY.MM.DD[...]).
if command -v yt-dlp &>/dev/null; then
  VER="$(yt-dlp --version 2>/dev/null || true)"
  if [[ "$VER" =~ ^([0-9]{4})\.([0-9]{2})\.([0-9]{2}) ]]; then
    STAMP="${BASH_REMATCH[1]}-${BASH_REMATCH[2]}-${BASH_REMATCH[3]}"
    if date -j -f "%Y-%m-%d" "$STAMP" "+%s" &>/dev/null; then
      VER_EPOCH="$(date -j -f "%Y-%m-%d" "$STAMP" "+%s")"
    else
      VER_EPOCH="$(date -d "$STAMP" "+%s" 2>/dev/null || echo "")"
    fi
    NOW_EPOCH="$(date "+%s")"
    if [[ -n "$VER_EPOCH" ]]; then
      AGE_DAYS=$(( (NOW_EPOCH - VER_EPOCH) / 86400 ))
      if (( AGE_DAYS > STALE_DAYS )); then
        echo "⚠️  yt-dlp still looks ${AGE_DAYS}d old (threshold ${STALE_DAYS}d)."
        echo "   YouTube breaks extractors often — check https://github.com/yt-dlp/yt-dlp/releases"
      else
        echo "✓ yt-dlp age OK (${AGE_DAYS}d ≤ ${STALE_DAYS}d)"
      fi
    fi
  fi
fi

echo ""
echo "Done. Re-run anytime with: npm run update:tools"
