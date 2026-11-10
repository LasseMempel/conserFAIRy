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
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
