#!/bin/sh
# Opens the resume editor on Linux. The first time: right click, "Run as a Program".
# That also makes the icon, and from then on this file opens with a double click.
cd -P "$(dirname "$0")" || exit
command -v node > /dev/null || NVM_DIR=~/.nvm . ~/.nvm/nvm.sh
grep -qsF "$PWD/" ~/.local/share/applications/resume-editor.desktop || node start.mjs shortcut
setsid -f node start.mjs > /dev/null 2>&1
