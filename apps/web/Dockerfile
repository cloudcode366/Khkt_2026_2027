# Web giáo viên: build Vite (địa chỉ API gắn lúc build) rồi phục vụ bằng nginx.
# Build: docker build -t khkt2627-web --build-arg VITE_API_URL=https://api.example.com ./apps/web
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_MODE=http
ARG VITE_API_URL
ARG VITE_STUDENT_APP_URL=
RUN test -n "$VITE_API_URL" || (echo "Thiếu --build-arg VITE_API_URL" && exit 1)
ENV VITE_API_MODE=$VITE_API_MODE VITE_API_URL=$VITE_API_URL VITE_STUDENT_APP_URL=$VITE_STUDENT_APP_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
