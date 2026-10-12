# Static build served by nginx. Built by .github/workflows/image.yml and pulled
# by the homelab "fusion" stack (internal only, behind Traefik's LAN allowlist).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run check && npm run build

FROM nginx:1.29-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
