# K6: công cụ đánh giá chấm AI. Build context là thư mục backend/ (cần src/Khkt.Api):
#   docker build -f backend/tools/grading-eval/Dockerfile -t khkt2627-grading-eval backend
# Dùng Dockerfile.dockerignore riêng (cạnh file này) vì backend/.dockerignore của image API loại tools/.
# Chạy (chỉ cần ANTHROPIC_API_KEY trong .env; biến khác bị bỏ qua):
#   docker run --rm --env-file /root/khkt2627/.env -v /root/khkt2627/k6:/out khkt2627-grading-eval --real --out /out/k6.csv
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src/Khkt.Api/Khkt.Api.csproj src/Khkt.Api/
COPY tools/grading-eval/GradingEval.csproj tools/grading-eval/
RUN dotnet restore tools/grading-eval/GradingEval.csproj
COPY src/ src/
COPY tools/grading-eval/ tools/grading-eval/
RUN dotnet publish tools/grading-eval/GradingEval.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
ENV TZ=Asia/Ho_Chi_Minh
COPY --from=build /app .
# Thư mục ghi kết quả (mount -v ...:/out). Chạy bằng root để ghi được vào thư mục mount của host.
RUN mkdir -p /out
ENTRYPOINT ["dotnet", "grading-eval.dll"]
CMD ["--out", "/out/k6.csv"]
