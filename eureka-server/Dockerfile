# ---- Build stage: compile the Spring Boot jar ----
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /build

# Cache dependencies first (faster rebuilds when only code changes)
COPY pom.xml .
RUN mvn -q dependency:go-offline

COPY src ./src
RUN mvn -q package -DskipTests

# ---- Run stage: slim JRE image with just the jar ----
FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /build/target/*.jar app.jar

RUN useradd --create-home --uid 1001 appuser
USER appuser

EXPOSE 8761
ENTRYPOINT ["java", "-jar", "app.jar"]
