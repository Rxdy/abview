# Lecteur d'annonces vocales : Python (bibliothèque standard) + Piper + aplay. Contexte de build : ce dossier.
FROM python:3.12-slim-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends alsa-utils ffmpeg libgomp1 \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir piper-tts==1.9.0
# Utilisateur ordinaire : l'accès au son vient de /dev/snd et du groupe audio donnés par le compose, pas de privilèges.
RUN useradd --system --create-home --uid 10001 lecteur
USER lecteur
WORKDIR /app
COPY --chown=lecteur lecteur.py ./
CMD ["python3", "-u", "lecteur.py"]
