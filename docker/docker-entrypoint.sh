#!/bin/sh
# Lancé en root par le conteneur : les dossiers montés depuis l'hôte (logs, données) peuvent appartenir à root (créés par une version
# précédente de l'image) ; on les remet à l'utilisateur « node », puis le serveur tourne sous cet utilisateur.
set -e
if [ "$(id -u)" = "0" ]; then
  mkdir -p /app/logs /app/donnees
  chown -R node:node /app/logs /app/donnees
  exec su-exec node "$@"
fi
exec "$@"
