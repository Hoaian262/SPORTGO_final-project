FROM mcr.microsoft.com/dotnet/sdk:10.0-alpine-amd64 AS build
WORKDIR /source
COPY SportGo.Api/SportGo.Api.csproj SportGo.Api/
RUN dotnet restore SportGo.Api/SportGo.Api.csproj
COPY SportGo.Api/ SportGo.Api/
COPY certs/prod-ca-2021.crt certs/
RUN dotnet publish SportGo.Api/SportGo.Api.csproj --no-restore -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine-amd64
RUN apk add --no-cache icu-libs icu-data-full tzdata
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=false
WORKDIR /app
COPY --from=build /app/publish .
USER $APP_UID
ENTRYPOINT ["dotnet","SportGo.Api.dll"]
