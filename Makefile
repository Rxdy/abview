# Makefile pour AbView
# Utilise client comme frontend principal (port 5175)

# Mode veille : ABVIEW_URL = adresse du serveur d'AbView (l'API, port 3333 en dev ; en production l'adresse de l'écran),
# ABVIEW_ADMIN_TOKEN = le jeton d'administration (le même que pour l'éditeur de disposition).
ABVIEW_URL ?= http://localhost:3333

.PHONY: veille-on veille-off veille-etat help run prod prod-browser get-token stop logs logs-api logs-files logs-stats logs-tail logs-clean reset restart-kiosk check-remote release preuves preuve

help:
	@echo "Commandes disponibles (utilise client comme frontend principal):"
	@echo "  run         - Lancement en mode développement"
	@echo "  prod        - Lancement en mode production (client + api)"
	@echo "  prod-browser - Ouvre le frontend client dans Chromium en mode kiosk (optionnel)"
	@echo "  get-token   - Récupération du token"
	@echo "  stop        - Arrêt des conteneurs"
	@echo "  logs        - Suivi des logs Docker"
	@echo "  logs-api    - Voir les logs via API (dernières 24h)"
	@echo "  logs-files  - Lister les fichiers de logs"
	@echo "  logs-stats  - Statistiques des logs"
	@echo "  logs-tail   - Suivre les logs en temps réel"
	@echo "  logs-clean      - Nettoyer les anciens logs"
	@echo "  reset           - Réinitialisation de l'environnement"
	@echo "  restart-kiosk   - Redémarrer Chromium sur le Pi (via SSH Tailscale)"
	@echo "  veille-on / veille-off / veille-etat - Mode veille : le mur de cadres photo à la place du tableau de bord (ABVIEW_URL, ABVIEW_ADMIN_TOKEN)"
	@echo "  check-remote    - Vérifie un déploiement à distance : docker, healthchecks, screenshot du kiosk (HOST=rp-meliodas par défaut)"

veille-on: ## Met l'écran en veille : le mur de cadres photo remplace le tableau de bord
	@test -n "$$ABVIEW_ADMIN_TOKEN" || { echo "ABVIEW_ADMIN_TOKEN manquant (le jeton d'administration)"; exit 1; }
	@curl -fsS -X PUT "$(ABVIEW_URL)/veille" -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"actif":true}'; echo

veille-off: ## Ramène l'écran au tableau de bord
	@test -n "$$ABVIEW_ADMIN_TOKEN" || { echo "ABVIEW_ADMIN_TOKEN manquant (le jeton d'administration)"; exit 1; }
	@curl -fsS -X PUT "$(ABVIEW_URL)/veille" -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"actif":false}'; echo

veille-etat: ## Dit si l'écran est en veille
	@curl -fsS "$(ABVIEW_URL)/veille"; echo

run:
	@echo "Lancement en mode dev..."
	docker compose up

prod:
	@echo "Lancement en mode prod (frontend + backend)..."
	docker compose -f docker-compose.prod.yml up -d

prod-browser:
	@echo "Ouverture du frontend client dans Chromium en mode kiosk..."
	chromium-browser \
		--kiosk \
		--autoplay-policy=no-user-gesture-required \
		--disable-features=PreloadMediaEngagementData,MediaEngagementBypassAutoplayPolicies \
		--disable-gesture-requirement-for-media-playback \
		--disable-infobars \
		--noerrdialogs \
		--check-for-update-interval=31536000 \
		--disable-session-crashed-bubble \
		--disable-component-extensions-with-background-pages \
		http://localhost &

get-token:
	npx tsx --env-file-if-exists=.env server/scripts/get_token.ts

stop:
	@echo "Arrêt des conteneurs et du navigateur..."
	docker compose down
	@echo "Fermeture de Chromium..."
	-pkill -f chromium || true

logs:
	@echo "Suivi des logs..."
	docker compose logs -f

logs-api:
	@test -n "$$ABVIEW_ADMIN_TOKEN" || { echo "ABVIEW_ADMIN_TOKEN manquant (le jeton d'administration : les journaux sont protégés)"; exit 1; }
	@echo "Logs API - Toutes les catégories (dernières 24h)..."
	@if command -v jq >/dev/null 2>&1; then \
		curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" http://localhost:3333/logs | jq '.logs[0:10] // []'; \
	else \
		echo "jq not found. Installing jq..."; \
		sudo apt-get update && sudo apt-get install -y jq; \
		curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" http://localhost:3333/logs | jq '.logs[0:10] // []'; \
	fi

logs-api-category:
	@test -n "$$ABVIEW_ADMIN_TOKEN" || { echo "ABVIEW_ADMIN_TOKEN manquant (le jeton d'administration : les journaux sont protégés)"; exit 1; }
	@echo "Usage: make logs-api-category CATEGORY=api HOURS=24"
	@echo "Exemple: make logs-api-category CATEGORY=theme HOURS=2"
	@if [ -z "$(CATEGORY)" ]; then echo "Erreur: spécifiez CATEGORY (api, theme, error, system, audio)"; exit 1; fi
	@echo "Logs $(CATEGORY) - dernières $(HOURS) heures..."
	@if command -v jq >/dev/null 2>&1; then \
		curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" "http://localhost:3333/logs/$(CATEGORY)?hours=$(or $(HOURS),24)" | jq '.logs[0:20] // []'; \
	else \
		echo "jq not found. Installing jq..."; \
		sudo apt-get update && sudo apt-get install -y jq; \
		curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" "http://localhost:3333/logs/$(CATEGORY)?hours=$(or $(HOURS),24)" | jq '.logs[0:20] // []'; \
	fi

logs-files:
	@test -n "$$ABVIEW_ADMIN_TOKEN" || { echo "ABVIEW_ADMIN_TOKEN manquant (le jeton d'administration : les journaux sont protégés)"; exit 1; }
	@echo "Fichiers de logs disponibles..."
	@if command -v jq >/dev/null 2>&1; then \
		curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" http://localhost:3333/logs-files | jq .; \
	else \
		echo "jq not found. Installing jq..."; \
		sudo apt-get update && sudo apt-get install -y jq; \
		curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" http://localhost:3333/logs-files | jq .; \
	fi

logs-stats:
	@test -n "$$ABVIEW_ADMIN_TOKEN" || { echo "ABVIEW_ADMIN_TOKEN manquant (le jeton d'administration : les journaux sont protégés)"; exit 1; }
	@echo "Statistiques des logs..."
	@if command -v jq >/dev/null 2>&1; then \
		curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" http://localhost:3333/logs-stats | jq .; \
	else \
		echo "jq not found. Installing jq..."; \
		sudo apt-get update && sudo apt-get install -y jq; \
		curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" http://localhost:3333/logs-stats | jq .; \
	fi

logs-tail:
	@echo "Suivi des logs en temps réel (toutes catégories)..."
	@if command -v jq >/dev/null 2>&1; then \
		while true; do \
			curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" http://localhost:3333/logs?hours=1 | jq -r '.logs[] | "\(.timestamp) [\(.category)] \(.message)"' | head -5; \
			sleep 30; \
			echo "--- Mise à jour $$(date) ---"; \
		done; \
	else \
		echo "jq not found. Installing jq..."; \
		sudo apt-get update && sudo apt-get install -y jq; \
		while true; do \
			curl -s -H "Authorization: Bearer $$ABVIEW_ADMIN_TOKEN" http://localhost:3333/logs?hours=1 | jq -r '.logs[] | "\(.timestamp) [\(.category)] \(.message)"' | head -5; \
			sleep 30; \
			echo "--- Mise à jour $$(date) ---"; \
		done; \
	fi

logs-clean:
	@echo "Nettoyage des logs de plus de 7 jours..."
	@find ./logs -name "*.log" -mtime +7 -delete 2>/dev/null || echo "Aucun fichier de logs trouvé"
	@echo "Logs nettoyés."

restart-kiosk:
	@echo "Redémarrage de Chromium sur rp-meliodas..."
	ssh -i ~/.ssh/id_ed25519_merlin rudya@rp-meliodas "bash ~/restart-chromium.sh"
	@echo "Chromium relancé."

check-remote:
	@HOST=$${HOST:-rp-meliodas}; bash scripts/check-remote.sh "$$HOST"

reset:
	@echo "Réinitialisation de l'environnement..."
	@docker compose down -v --rmi local
	@echo "Suppression des dossiers node_modules..."
	@rm -rf ./server/node_modules
	@rm -rf ./client/node_modules
	@echo "Suppression du cache npm..."
	@npm cache clean --force
	@echo "Environnement réinitialisé. Tu peux relancer avec 'make run' ou 'make prod'."

services:
	@echo "=== État des services AbView ==="
	@echo ""
	@# Vérifier l'état des services
	@if docker compose ps --format json | jq -e '.[] | select(.Name == "abview-client-1") | .State' >/dev/null 2>&1; then \
		CLIENT_STATE=$$(docker compose ps --format json | jq -r '.[] | select(.Name == "abview-client-1") | .State'); \
		if [ "$$CLIENT_STATE" = "running" ]; then \
			echo "🌐 Frontend      : RUNNING  → http://localhost:5175"; \
		else \
			echo "🌐 Frontend      : STOPPED  → http://localhost:5175 (port indisponible)"; \
		fi; \
	else \
		echo "🌐 Frontend      : STOPPED  → http://localhost:5175 (service non démarré)"; \
	fi
	@if docker compose ps --format json | jq -e '.[] | select(.Name == "abview-api-1") | .State' >/dev/null 2>&1; then \
		API_STATE=$$(docker compose ps --format json | jq -r '.[] | select(.Name == "abview-api-1") | .State'); \
		if [ "$$API_STATE" = "running" ]; then \
			echo "🔧 Backend API   : RUNNING  → http://localhost:3333"; \
			echo "📊 Logs API      : RUNNING  → http://localhost:3333/logs"; \
			echo "📋 Health check  : RUNNING  → http://localhost:3333/health"; \
		else \
			echo "🔧 Backend API   : STOPPED  → http://localhost:3333 (port indisponible)"; \
			echo "📊 Logs API      : STOPPED  → http://localhost:3333/logs (port indisponible)"; \
			echo "📋 Health check  : STOPPED  → http://localhost:3333/health (port indisponible)"; \
		fi; \
	else \
		echo "🔧 Backend API   : STOPPED  → http://localhost:3333 (service non démarré)"; \
		echo "📊 Logs API      : STOPPED  → http://localhost:3333/logs (service non démarré)"; \
		echo "📋 Health check  : STOPPED  → http://localhost:3333/health (service non démarré)"; \
	fi
	@echo ""
	@echo "=== Commandes utiles ==="
	@echo "make run          - Lancer en mode développement"
	@echo "make prod         - Lancer en mode production"
	@echo "make logs         - Suivre tous les logs"
	@echo "make logs-tail    - Logs en temps réel"
	@echo "make stop         - Arrêter tous les services"
release: ## Publie une version : make release V=1.0.0 (la version doit être en tête du CHANGELOG ; tag vX.Y.Z sur main, la CI pose la version sur les images et crée la release)
	@scripts/release.sh "$(V)"

preuves: ## Rejoue toutes les preuves du registre des risques (docs/risques.md) ; un test sauté fait échouer
	@node scripts/preuves.mjs

preuve: ## Rejoue la preuve d'un risque : make preuve ID=R-07
	@node scripts/preuves.mjs $(ID)
