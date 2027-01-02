#!/bin/sh
# Junta la sala con los efectos de la skill en la carpeta que se publica: sh armar.sh DESTINO
set -e; A=$(cd "$(dirname "$0")" && pwd); K="$A/../.claude/skills/editar-reel"; mkdir -p "$1"
cp "$A"/index.html "$A"/estilo.css "$A"/*.js "$K/efectos.js" "$K/sonidos.js" "$K/logo-ohlala.png" "$1/"
