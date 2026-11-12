# conserFAIRy web: builds the SPA and serves it with nginx (non-root), proxying the backend.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Instance theme (WP-028): neutral | nfdi4objects; brand logos are taken from src/themes/<name>/brand/ if present.
ARG VITE_THEME=neutral
ENV VITE_THEME=$VITE_THEME
ARG VITE_RECOMMENDED_FORM=
ENV VITE_RECOMMENDED_FORM=$VITE_RECOMMENDED_FORM
# Path prefix (WP-105): empty = root, else e.g. /conserfairy. Vite's base and the nginx config both follow it.
ARG URL_PREFIX=
ENV URL_PREFIX=$URL_PREFIX
RUN printf '%s\n' "$URL_PREFIX" | grep -Eqx '(/[a-z0-9-]+)?' || { echo "URL_PREFIX must be empty or like /conserfairy" >&2; exit 1; }
RUN npm run build \
    && sed "s|\${URL_PREFIX}|$URL_PREFIX|g" nginx.conf.template > nginx.conf

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY --from=build /app/nginx.conf /etc/nginx/conf.d/default.conf
# Only our build: nginx's own welcome page must not answer outside the prefix.
USER root
RUN rm -rf /usr/share/nginx/html/*
USER 101
ARG URL_PREFIX=
COPY --from=build /app/dist /usr/share/nginx/html${URL_PREFIX}/
EXPOSE 8080
