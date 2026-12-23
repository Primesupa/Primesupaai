FROM node:22-bookworm-slim AS live-sdk-build
WORKDIR /build
COPY frontend/live-agent-entry.mjs ./live-agent-entry.mjs
RUN npm install --prefix /tmp/primesupa-live-sdk --no-save --no-audit --no-fund @google/genai@3.7.0 esbuild@0.25.0 \
    && /tmp/primesupa-live-sdk/node_modules/.bin/esbuild ./live-agent-entry.mjs --bundle --platform=browser --format=iife --global-name=PrimesupaLiveBundle --target=es2022 --outfile=./gemini-live.bundle.js

FROM maven:3.9.9-eclipse-temurin-17
WORKDIR /app
COPY . .
COPY VERSION ./VERSION
COPY --from=live-sdk-build /build/gemini-live.bundle.js ./frontend/gemini-live.bundle.js
RUN mvn --batch-mode -f backend/pom.xml verify dependency:copy-dependencies -DoutputDirectory=target/dependency
EXPOSE 10000
CMD ["java", "-XX:MaxRAMPercentage=65.0", "-XX:+UseSerialGC", "-XX:+ExitOnOutOfMemoryError", "-Xss512k", "-cp", "backend/target/uml-studio-1.0.0.jar:backend/target/dependency/*", "studio.uml.Main"]
