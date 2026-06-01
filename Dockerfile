FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY prototype/package.json prototype/package-lock.json ./prototype/
RUN npm ci && npm ci --prefix prototype
COPY prototype ./prototype
COPY src/summai ./src/summai
COPY src/crypto.js ./src/crypto.js
COPY config ./config
RUN npm run app:build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV SUMAI_HOST=0.0.0.0
ENV SUMAI_PORT=3001
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/src ./src
COPY --from=build /app/prototype/dist ./prototype/dist
COPY --from=build /app/config ./config
RUN mkdir -p data/summai-uploads
EXPOSE 3001
VOLUME ["/app/data"]
CMD ["node", "src/summai/server.js"]
