FROM node:26-alpine3.24

RUN apk add --no-cache curl

WORKDIR /usr/src/app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

USER node

EXPOSE 1500

HEALTHCHECK --interval=20s --timeout=10s CMD curl --max-time 5 --fail http://localhost:1500 || killall -9 node

CMD [ "node", "index.js" ]
