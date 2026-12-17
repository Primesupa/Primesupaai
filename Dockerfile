FROM maven:3.9.9-eclipse-temurin-17
WORKDIR /app
COPY . .
COPY VERSION ./VERSION
RUN mvn --batch-mode -f backend/pom.xml verify dependency:copy-dependencies -DoutputDirectory=target/dependency
EXPOSE 10000
CMD ["java", "-XX:MaxRAMPercentage=65.0", "-XX:+UseSerialGC", "-XX:+ExitOnOutOfMemoryError", "-Xss512k", "-cp", "backend/target/uml-studio-1.0.0.jar:backend/target/dependency/*", "studio.uml.Main"]
