FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source
COPY SportGo.Api/SportGo.Api.csproj SportGo.Api/
RUN dotnet restore SportGo.Api/SportGo.Api.csproj
COPY SportGo.Api/ SportGo.Api/
COPY certs/prod-ca-2021.crt certs/
RUN dotnet publish SportGo.Api/SportGo.Api.csproj -c Release --no-restore -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "SportGo.Api.dll"]
