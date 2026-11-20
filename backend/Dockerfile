# Build: docker build -t khkt2627-api ./backend   (hoặc docker compose build trong thư mục backend/)
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src/Khkt.Api/Khkt.Api.csproj src/Khkt.Api/
RUN dotnet restore src/Khkt.Api/Khkt.Api.csproj
COPY src/ src/
RUN dotnet publish src/Khkt.Api/Khkt.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
# tzdata: múi giờ Asia/Ho_Chi_Minh (tính "tuần hiện tại"); curl: healthcheck.
RUN apt-get update \
    && apt-get install -y --no-install-recommends tzdata curl \
    && apt-get clean
ENV ASPNETCORE_URLS=http://+:8080 \
    ASPNETCORE_ENVIRONMENT=Production \
    TZ=Asia/Ho_Chi_Minh \
    Audio__Root=/data/audio
COPY --from=build /app .
RUN mkdir -p /data/audio && chown -R app:app /data
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD curl -fsS http://localhost:8080/health || exit 1
ENTRYPOINT ["dotnet", "Khkt.Api.dll"]
