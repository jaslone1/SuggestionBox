FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY ["SuggestionBox.Api.csproj", "./"]
RUN dotnet restore "SuggestionBox.Api.csproj"
COPY . .
RUN dotnet publish "SuggestionBox.Api.csproj" -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS final
WORKDIR /app
COPY --from=build /app/publish .
# Render routes traffic to port 8080 or the PORT environment variable
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "SuggestionBox.Api.dll"]