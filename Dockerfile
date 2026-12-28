
FROM node:24-alpine3.21 as build-stage
WORKDIR /app

COPY package*.json ./
COPY . .

COPY --from=golang:1.26.0-alpine /usr/local/go /usr/local/go
ENV PATH="/usr/local/go/bin:${PATH}"

RUN npm install
RUN npm run build

FROM nginx:alpine as run-stage
WORKDIR /app
COPY --from=build-stage /app/dist/ /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
