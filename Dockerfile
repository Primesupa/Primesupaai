FROM maven:3.9.9-eclipse-temurin-17
WORKDIR /app
COPY . .
RUN mvn --batch-mode -f backend/pom.xml -DskipTests package
EXPOSE 10000
CMD ["mvn", "--batch-mode", "-f", "backend/pom.xml", "exec:java"]
