FROM node:22-alpine AS web-build
WORKDIR /src/web

COPY web/package.json web/package-lock.json ./
RUN npm ci

COPY web/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY src/Tamiz.Api/Tamiz.Api.csproj src/Tamiz.Api/
RUN dotnet restore src/Tamiz.Api/Tamiz.Api.csproj

COPY src/Tamiz.Api/ src/Tamiz.Api/
RUN dotnet publish src/Tamiz.Api/Tamiz.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
ENV DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish .
COPY --from=web-build /src/web/dist ./wwwroot

EXPOSE 80
ENTRYPOINT ["dotnet", "Tamiz.Api.dll"]