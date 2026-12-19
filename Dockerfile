# syntax=docker/dockerfile:1

# Stage 1: Build React + Vite Frontend
FROM node:20-alpine AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Bundle Frontend Static Assets into Spring Boot & Build Fat JAR
FROM maven:3.9.9-eclipse-temurin-17-alpine AS backend-build
WORKDIR /app/backend
COPY backend/pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY backend/src ./src
COPY --from=frontend-build /app/frontend/dist ./src/main/resources/static
RUN mvn -B package -DskipTests

# Stage 3: Lightweight Production Runtime for Render (Java 17 + Python 3 ML)
FROM eclipse-temurin:17-jre-alpine AS runtime
WORKDIR /app

RUN apk add --no-cache python3 py3-pillow py3-numpy

COPY --from=backend-build /app/backend/target/dzone-backend-1.0.0.jar /app/app.jar
COPY data/github_datasets_cache /app/data/github_datasets_cache
COPY python_ml /app/python_ml

ENV PORT=10000
ENV DZONE_DATASETS_DIR=/app/data/github_datasets_cache
ENV DZONE_PYTHON_ENABLED=true
ENV DZONE_PYTHON_SCRIPT=/app/python_ml/dzone_ml_engine.py
ENV JAVA_TOOL_OPTIONS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0 -Djava.security.egd=file:/dev/urandom"

EXPOSE 10000
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
