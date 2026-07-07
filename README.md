# BI Platform — customizable sales / purchases / stock dashboards

A self-hosted, fully customizable alternative to Grafana/Kibana, built for
**business data** (sales, purchases, stock) in **PostgreSQL**.

- **Backend:** Java 17 + Spring Boot (REST API over Postgres via JDBC)
- **Frontend:** React + TypeScript + Vite + Apache ECharts
- **Why it's more customizable:** every chart is a raw ECharts option object, so
  you can build *any* visualization ECharts supports — not a fixed panel set.

```
bi-platform/
├── backend/          Java Spring Boot API  (port 4000)
│   ├── sql/          schema.sql + seed.sql
│   └── src/main/java/com/biplatform/...
└── frontend/         React dashboard       (port 5173)
```

## Prerequisites
- PostgreSQL running
- Java 17+ and Maven
- Node 18+ (for the frontend)

## 1. Database
```bash
# create the database (run once)
psql -U postgres -c "CREATE DATABASE bi_platform;"

# load schema + sample data
psql -U postgres -d bi_platform -f backend/sql/schema.sql
psql -U postgres -d bi_platform -f backend/sql/seed.sql
```

## 2. Backend (Java)
Credentials come from environment variables — never hardcoded.
PowerShell:
```powershell
$env:PGPASSWORD = "your_real_password"   # rotate the one you shared earlier!
$env:PGDATABASE = "bi_platform"
cd backend
mvn spring-boot:run
```
API is now on http://localhost:4000 — test: http://localhost:4000/api/health

## 3. Frontend (React)
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173

## Next steps (roadmap)
1. **Auth** — login + roles (who sees which dashboard)
2. **Dashboard builder** — drag-drop panels so end-users build their own views
3. **Saved dashboards** — persist layouts to a `dashboards` table
4. **More data sources** — beyond Postgres
5. **Alerts** — e.g. email when stock hits reorder level
