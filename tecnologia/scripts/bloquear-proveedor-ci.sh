#!/usr/bin/env bash
# T038 · CI simulada de la 007: comprueba que no hay credenciales del proveedor en el entorno y bloquea la salida a sus hosts.
# Falla si encuentra credenciales, si la asistencia no está en modo simulado o deshabilitado, o si algún host sigue alcanzable.
set -euo pipefail
hosts=${HOSTS_PROVEEDOR:-generativelanguage.googleapis.com aiplatform.googleapis.com}
if env | grep -iE '^(GEMINI|GOOGLE_API|GOOGLE_GENAI|GOOGLE_APPLICATION_CREDENTIALS)[A-Z_]*=' > /dev/null; then
  echo 'Hay credenciales del proveedor en el entorno.' >&2; exit 1
fi
if [ -n "${ASISTENCIA_IA_MODO:-}" ] && [ "$ASISTENCIA_IA_MODO" != deshabilitada ]; then
  echo "ASISTENCIA_IA_MODO=$ASISTENCIA_IA_MODO no es simulado." >&2; exit 1
fi
for h in $hosts; do
  for ip in $(getent ahosts "$h" | awk '{print $1}' | sort -u || true); do
    if [[ $ip == *:* ]]; then sudo ip6tables -I OUTPUT -d "$ip" -j REJECT; else sudo iptables -I OUTPUT -d "$ip" -j REJECT; fi
  done
  printf '0.0.0.0 %s\n:: %s\n' "$h" "$h" | sudo tee -a /etc/hosts > /dev/null
  if curl --silent --max-time 5 --output /dev/null "https://$h/"; then echo "El proveedor $h sigue alcanzable." >&2; exit 1; fi
  echo "Salida a $h bloqueada."
done
