# ---- Build stage ----
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

# ---- Runtime stage ----
FROM eclipse-temurin:17-jre
WORKDIR /app
RUN useradd --create-home --uid 1001 appuser
COPY --from=build /app/target/search-service-*.jar app.jar
USER appuser
EXPOSE 8087

# Requires env vars at runtime — see .env.example
# (JWT_SECRET, INTERNAL_SERVICE_TOKEN, ELASTICSEARCH_URL, PRODUCT_SERVICE_URL, ...)
ENTRYPOINT ["java", "-jar", "app.jar"]
