# AI-Powered E-Commerce Platform

### A Scalable, Distributed E-Commerce System Built with Polyglot Microservices Architecture

An AI-powered e-commerce platform built using a **polyglot microservices architecture**, combining Java Spring Boot, Node.js, Python FastAPI, and modern distributed systems technologies.

The platform is designed to support independent service deployment, scalable communication, event-driven workflows, secure authentication, intelligent product recommendations, and efficient product discovery.

---

## Architecture Overview

The system follows a distributed microservices architecture where each service owns its business logic and communicates through synchronous REST APIs or asynchronous event-driven messaging.

### High-Level Architecture

```mermaid
flowchart TD
    C[Client / Frontend] --> G[API Gateway]
    G --> E[Eureka Service Discovery]

    G --> A[Auth Service]
    G --> U[User Service]
    G --> P[Product Service]
    G --> O[Order Service]
    G --> S[Search Service]
    G --> AI[AI Recommendation Service]

    O --> K[Apache Kafka]
    K --> PAY[Payment Service]
    K --> N[Notification Service]

    A --> DB1[(MySQL)]
    P --> DB2[(PostgreSQL)]
    U --> DB3[(PostgreSQL)]
    O --> DB4[(PostgreSQL)]

    AI --> V[ML / GenAI]
    S --> ES[(Elasticsearch)]

    G --> R[Redis Cache]
```

## Technology Stack

| Category | Technologies |
|---|---|
| Backend | Java, Spring Boot, Node.js, Express.js, Python, FastAPI |
| API Gateway | Spring Cloud Gateway |
| Service Discovery | Netflix Eureka |
| Security | Spring Security, JWT |
| Databases | MySQL, PostgreSQL |
| ORM | Spring Data JPA, Prisma |
| Messaging | Apache Kafka |
| Caching | Redis |
| Search | Elasticsearch |
| AI/ML | Python, FastAPI, Machine Learning, Generative AI |
| Containerization | Docker |
| Cloud | AWS |
| CI/CD | GitHub Actions |
| Version Control | Git, GitHub |

## Microservices

### 1. Eureka Discovery Server
**Technology:** Java, Spring Boot, Netflix Eureka

- Centralized service registration and discovery.
- Allows services to dynamically discover other services.
- Supports communication between independently deployed services.

### 2. API Gateway
**Technology:** Java, Spring Boot, Spring Cloud Gateway

- Single entry point for client requests.
- Routes requests to appropriate microservices.
- Centralized request routing.
- Service discovery integration.
- Designed for future gateway-level authentication and rate limiting.

### 3. Authentication Service
**Technology:** Java, Spring Boot, Spring Security, JWT, MySQL

- User registration and login.
- Password encryption.
- JWT-based authentication.
- Secure authentication endpoints.
- Token-based authorization.

### 4. Product Service
**Technology:** Java, Spring Boot, PostgreSQL, Spring Data JPA

- Product management.
- Product CRUD operations.
- Persistent product storage.
- RESTful API endpoints.
- Independent product database.

### 5. User Service
**Technology:** Node.js, Express.js, Prisma, PostgreSQL

- Independent user profile management.
- RESTful API development.
- Prisma ORM for database operations.
- PostgreSQL integration.
- Eureka service registration and heartbeat management.

### 6. Order Service
**Technology:** Java, Spring Boot, PostgreSQL

- Order creation and management.
- Order lifecycle tracking.
- Integration with payment workflows.
- Event-driven communication through Kafka.

### 7. Payment Service
**Technology:** Node.js, Express.js, PostgreSQL

- Payment processing workflows.
- Payment status management.
- Asynchronous communication with the Order Service.
- Kafka-based event handling.

### 8. Notification Service
**Technology:** Python, FastAPI

- Event-driven notifications.
- Consumes Kafka events.
- Handles order and payment-related notifications.

### 9. Search Service
**Technology:** Elasticsearch

- Full-text product search.
- Efficient product discovery.
- Search indexing and querying.
- Supports scalable product search functionality.

### 10. AI Recommendation Service
**Technology:** Python, FastAPI, Machine Learning, Generative AI

- Intelligent product recommendations.
- Personalized product discovery.
- Recommendation generation using ML/AI.
- Integration with the e-commerce platform.

---

## Distributed Systems Concepts

The project incorporates important distributed systems concepts:

- **Service Discovery:** Dynamic service registration and discovery using Eureka.
- **API Gateway Pattern:** Centralized entry point for microservice communication.
- **Database per Service:** Independent database ownership for data isolation.
- **Event-Driven Architecture:** Asynchronous communication using Apache Kafka.
- **JWT Authentication:** Secure, token-based authentication.
- **Caching:** Redis-based caching for improved performance.
- **Load Balancing:** Designed to support multiple service instances.
- **Fault Tolerance:** Independent service execution and failure isolation.
- **Polyglot Persistence:** Different databases and technologies based on service requirements.
- **Scalability:** Independent scaling of individual microservices.

## Project Structure

```text
AI-Ecommerce-Microservices/
│
├── eureka-server/
├── api-gateway/
├── auth-service/
├── product-service/
├── user-service/
├── order-service/
├── payment-service/
├── cart-service/
├── notification-service/
├── search-service/
├── ai-recommendation-service/
│
├── docker-compose.yml
├── README.md
└── .github/
    └── workflows/
```

*The structure represents the overall target architecture. Individual service folders are added as implementation progresses.*

## Current Implementation Status

| Component | Status |
|---|---|
| Eureka Server | Completed |
| API Gateway | Completed |
| Authentication Service | Completed |
| Product Service | Completed |
| User Service | In development |
| Order Service | Planned |
| Payment Service | Planned |
| Notification Service | Planned |
| Search Service | Planned |
| AI Recommendation Service | Planned |
| Docker Deployment | Pending |
| AWS Deployment | Pending |
| CI/CD Pipeline | Pending |

**Current milestone:** Four core services have been built, tested locally, and integrated successfully, including Eureka registration, gateway routing, JWT authentication, and product CRUD operations. Dockerfiles have also been committed to the GitHub repository.

## Getting Started

### Prerequisites

- Java 17+
- Maven
- Node.js 22+
- PostgreSQL
- MySQL
- Docker (for containerized deployment)

### Running the Services

1. Clone the repository:

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd AI-Ecommerce-Microservices
```

2. Configure the required database connections and environment variables for each service.

3. Start the Eureka Server.

4. Start the API Gateway.

5. Start the Authentication and Product Services.

6. Start additional services as they become available.

7. Access the services through the API Gateway.

### Service Ports

| Service | Port |
|---|---:|
| API Gateway | 8080 |
| Eureka Server | 8761 |
| Auth Service | 8081 |
| Product Service | Configured in service application properties |
| User Service | 8083 (planned configuration) |

*Check individual service configuration files for the latest port assignments.*

### Docker Compose — Full Stack

The entire platform (all 10 microservices, React frontend, MySQL, PostgreSQL, Elasticsearch) runs via `docker-compose.yml` at the repo root. Container host ports are offset to coexist with locally-running dev services:

| Endpoint | Host port |
|---|---:|
| Frontend (nginx, SPA) | http://localhost:3000 |
| API Gateway | http://localhost:9080 |
| Eureka dashboard | http://localhost:18761 |

```bash
cp .env.example .env          # fill in dev secrets

docker compose build          # build all images (first run is slow)
docker compose up -d          # start everything
docker compose ps             # status
docker compose logs -f api-gateway   # follow one service's logs
docker compose down           # stop (data volumes are kept)
docker compose down -v        # DESTRUCTIVE: stop and delete all data
```

Notes:

- Browser traffic goes through the frontend → `VITE_API_BASE_URL` (default `http://localhost:9080`) → gateway. Internal service-to-service traffic uses Docker DNS service names only.
- One PostgreSQL container hosts one database per service (`ecommerce_product`, `ecommerce_user`, `ecommerce_order`, `ecommerce_payment`, `ecommerce_notification`); MySQL hosts `ecommerce_auth`.
- Elasticsearch runs with security disabled (dev only). Index products via `POST /api/search/index/sync` with the `X-Internal-Token` header (internal endpoint — call it service-to-service, not from the browser).
- Databases are empty on first boot — create an admin user via `POST /api/auth/register`, promote `role` to `ADMIN` in `auth_users`, then create products via `POST /api/products`.
- JVM services are capped at `-Xmx512m`; the full stack idles around ~4.5 GB RAM (Docker Desktop VM ≥ 8 GB recommended).

## Future Enhancements

- Complete all planned microservices.
- Implement Kafka-based order and payment workflows.
- Introduce Redis caching and rate limiting.
- Integrate Elasticsearch for product discovery.
- Build personalized AI recommendation capabilities.
- Deploy the platform on AWS.
- Implement automated CI/CD using GitHub Actions.
- Add centralized logging, monitoring, and distributed tracing.
- Introduce comprehensive integration and end-to-end testing.

## Learning Objectives

This project explores practical implementation of:

- Microservices Architecture
- Distributed Systems
- Event-Driven Architecture
- Service Discovery and Load Balancing
- API Gateway Pattern
- Database per Service Pattern
- Authentication and Authorization
- Polyglot Microservices
- Machine Learning and Generative AI Integration
- Cloud-Native Application Development

## Author

**Rovan**

B.Tech Computer Science and Engineering

[GitHub](https://github.com/MULLANGIROVAN) | [LinkedIn](https://www.linkedin.com/in/mullangirovan/)

---

*Building scalable, intelligent, and distributed systems through hands-on engineering.*
