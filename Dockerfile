# Multi-stage Dockerfile for AbView
# Build stage for frontend
FROM node:26-alpine@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f AS frontend-builder

WORKDIR /app/client

# Copy package files
COPY client/package*.json ./

# Install ALL dependencies (including dev) for build
RUN npm ci

# La version de l'app vient de CHANGELOG.md (lu par vite.config.ts via ../CHANGELOG.md)
COPY CHANGELOG.md /app/CHANGELOG.md

# Copy source code
COPY client/ .

# Build the application
RUN npm run build

# Production stage for frontend
FROM nginx:alpine@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae AS frontend

# Copy built assets from builder stage
COPY --from=frontend-builder /app/client/dist /usr/share/nginx/html

# Copy nginx configuration
COPY docker/nginx.conf /etc/nginx/nginx.conf

EXPOSE 80

# Backend build stage
FROM node:26-alpine@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f AS backend-builder

WORKDIR /app

# Copy package files
COPY server/package*.json ./

# Install ALL dependencies (including dev) for compilation
RUN npm ci

# Copy source code
COPY server/ .

# Compile TypeScript to JavaScript (output goes to /app/build). Pas de --ignore-ts-errors : une erreur de type fait échouer le build (R-10)
RUN node ace build && ls -la /app/build/bin/ && echo "✓ Backend build successful"

# Backend production stage
FROM node:26-alpine@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f AS backend
RUN apk add --no-cache curl su-exec

WORKDIR /app

# Copy compiled output from builder
COPY --from=backend-builder /app/build ./

# Copy package files to install production deps
COPY server/package*.json ./

# Install only production dependencies
RUN npm ci --omit=dev

# Dossiers où le serveur écrit (journaux, configurations, archives du récap) : propriété de l'utilisateur node, même sans volume monté
RUN mkdir -p logs donnees app/database/recap && chown -R node:node logs donnees app/database

# Verify that server.js exists
RUN ls -la /app/bin/server.js || (echo "ERROR: /app/bin/server.js not found!" && exit 1)

EXPOSE 3333

# Le serveur ne tourne pas en root : le script d'entrée remet les volumes (logs, données) à l'utilisateur node puis lui laisse la main
COPY docker/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh
ENTRYPOINT ["docker-entrypoint.sh"]

# Default command for backend
CMD ["node", "bin/server.js"]