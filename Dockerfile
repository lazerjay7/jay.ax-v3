FROM node:26-alpine AS build
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci --ignore-scripts
COPY . .
ARG BIRTHDAY
ARG BETA
RUN BIRTHDAY="$BIRTHDAY" BETA="$BETA" npm run build

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/app/data
COPY --from=build /app/build ./build
COPY package.json ./
RUN mkdir data && chown node:node data
USER node
VOLUME /app/data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=2s CMD wget -qO /dev/null http://127.0.0.1:3000/api/guestbook || exit 1
CMD ["node", "build"]
