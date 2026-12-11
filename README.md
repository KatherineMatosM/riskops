# RiskOps - Sistema de evaluación y gestión de riesgos operacionales

Aplicación web para registrar, evaluar, priorizar y dar seguimiento a los riesgos
operacionales de una organización, desde su identificación hasta sus planes de
mitigación.

## Funcionalidades

- **Riesgos:** registro, edición, búsqueda, filtros, asignación de responsables e
  historial de cambios. La eliminación requiere confirmación, está reservada a
  administradores y gestores de riesgos, y elimina también las evaluaciones,
  planes, acciones e historial asociados.
- **Evaluación y matriz:** probabilidad e impacto de 1 a 5, cálculo del nivel de
  riesgo y consulta en una matriz de 5 × 5.
- **Mitigaciones:** planes y acciones con responsable, estado, progreso y fecha
  límite. El módulo muestra todos los planes, con los pendientes primero y
  ordenados por vencimiento; permite buscar, filtrar, ordenar y crear un plan
  eligiendo el riesgo. El acceso **Gestionar** desde un riesgo conserva ese filtro.
- **Dashboard y análisis:** indicadores, gráficos, tendencias y seguimiento de
  mitigaciones vencidas.
- **Reportes:** generación y descarga en TXT de riesgos, mitigaciones y riesgos
  críticos. La descarga utiliza la última generación y conserva los caracteres
  españoles en UTF-8.
- **Usuarios y sesión:** autenticación JWT, permisos por rol, notificaciones y
  perfil con cambio de contraseña. Los roles son `ADMIN`, `RISK_MANAGER`,
  `ANALYST` y `VIEWER`.

## Capturas del sistema

Capturas reales de la aplicación con datos ficticios de demostración.

### Dashboard

Indicadores y gráficas para consultar la exposición al riesgo y el avance de los planes.

![Dashboard de RiskOps con indicadores, distribución de riesgos y estado de mitigaciones](docs/images/dashboard.png)

<details>
<summary>Ver riesgos, matriz, mitigaciones, análisis y reportes</summary>

### Registro de riesgos

Búsqueda, filtros y seguimiento del estado, nivel y puntuación de cada riesgo.

![Registro de riesgos con filtros, niveles de exposición y acciones de gestión](docs/images/riesgos.png)

### Matriz de riesgo

Distribución de los riesgos según su probabilidad e impacto en una matriz de 5 × 5.

![Matriz de riesgo con los registros distribuidos por probabilidad e impacto](docs/images/matriz-riesgos.png)

### Mitigaciones

Planes con responsables, progreso, fechas límite y alertas de vencimiento.

![Planes de mitigación con responsables, estados, barras de progreso y vencimientos](docs/images/mitigaciones.png)

### Análisis inteligente

Recomendaciones, categorías destacadas y planes atrasados que requieren seguimiento.

![Análisis de riesgos con recomendaciones, clasificación por categoría y mitigaciones atrasadas](docs/images/analisis.png)

### Reportes

Reportes generados de riesgos, mitigaciones y riesgos críticos, con descarga en TXT.

![Reportes de riesgos, mitigaciones y riesgos críticos con botones para descargar archivos TXT](docs/images/reportes.png)

</details>

## Tecnologías

| Capa | Tecnologías |
| --- | --- |
| Frontend | React 18, JavaScript, React Router 6, Axios, Recharts y Lucide |
| Backend | Python 3.12, FastAPI, SQLAlchemy, Pydantic, PyJWT y bcrypt |
| Base de datos | Microsoft SQL Server 2022 y ODBC Driver 18 |
| Migraciones | Alembic |
| Pruebas | Pytest, Jest y comprobaciones de integración con Node.js y Chrome |
| Infraestructura | Docker Compose, Nginx y GitHub Actions |

## Inicio con Docker

### 1. Preparar la configuración

Necesitas Docker con soporte para contenedores Linux y Docker Compose v2.
Ejecuta los comandos desde la raíz del repositorio.

Copia la configuración de ejemplo si todavía no tienes un archivo `.env`:

PowerShell:

```powershell
Copy-Item .env.example .env
```

Linux o macOS:

```sh
cp .env.example .env
```

Edita `.env` antes de iniciar:

| Variables | Uso |
| --- | --- |
| `MSSQL_SA_PASSWORD` | Contraseña de SQL Server; Compose también la utiliza como `DB_PASSWORD` del backend. |
| `DB_NAME`, `DB_USER` | Nombre de la base de datos y usuario de conexión; el ejemplo usa `sa`. |
| `SECRET_KEY`, `JWT_SECRET_KEY`, `JWT_EXPIRE_MINUTES` | Configuración de secretos y duración del token en minutos. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` | Cuenta de administrador que crea la inicialización. |
| `CORS_ORIGINS` | Orígenes permitidos, separados por comas; por defecto, `http://localhost:3000`. |
| `REACT_APP_API_URL` | URL de la API para el frontend; en Docker, `/api/v1`. |
| `AUTO_CREATE_TABLES` | Mantén `false` para administrar el esquema mediante Alembic. |

Sustituye los secretos y contraseñas de ejemplo. SQL Server requiere una
contraseña que cumpla su política de complejidad. El archivo `.env` está excluido
del control de versiones.

### 2. Construir e inicializar

Para una instalación nueva:

```sh
docker compose build
docker compose up -d sqlserver
docker compose run --rm backend python -m app.database.bootstrap
docker compose up -d
```

El bootstrap espera la conexión, crea la base de datos si falta, aplica las
migraciones de Alembic y carga roles, categorías y administrador. Se ejecuta
explícitamente: iniciar la API no aplica las migraciones ni carga esos datos.

El comando admite bases nuevas o ya versionadas con Alembic. Para una base
anterior creada con `create_all`, consulta la
[documentación del backend](backend/README.md) antes de ejecutarlo; no convierte
automáticamente su historial de migraciones.

### 3. Acceder

| Servicio | URL |
| --- | --- |
| Aplicación | [http://localhost:3000](http://localhost:3000) |
| Inicio de sesión | [http://localhost:3000/login](http://localhost:3000/login) |
| API REST | [http://localhost:8000/api/v1](http://localhost:8000/api/v1) (prefijo de las rutas) |
| Swagger UI | [http://localhost:8000/docs](http://localhost:8000/docs) |
| Estado de la API | [http://localhost:8000/health](http://localhost:8000/health) |

Inicia sesión con `ADMIN_EMAIL` y `ADMIN_PASSWORD` del `.env` utilizado al
inicializar la base. Si esa cuenta ya existía, repetir el bootstrap conserva su
contraseña; puedes cambiarla desde el perfil.

Las rutas de negocio requieren `Authorization: Bearer <token>` y aplican permisos
por rol. Por ejemplo, `GET /api/v1/mitigation-plans` devuelve todos los planes con
los títulos de sus riesgos y los nombres de sus responsables.

### Operación habitual

```sh
docker compose ps
docker compose logs -f backend
```

Para detener el entorno conservando los datos de SQL Server:

```sh
docker compose down
```

SQL Server guarda los datos en el volumen `riskops_sqlserver_data`. Añadir
`--volumes` a `down` elimina ese volumen y sus datos.

El frontend compilado usa Nginx para servir React, resolver la navegación directa
a sus rutas y reenviar `/api/` al backend. `REACT_APP_API_URL` se aplica durante la
compilación; si la cambias, reconstruye el frontend:

```sh
docker compose up -d --build frontend
```

Si esa variable contiene solo un origen, como `http://localhost:8000`, el cliente
completa `/api/v1`. Las rutas explícitas, como `/api/v1` o un prefijo de un proxy,
se conservan.

## Desarrollo local

Para ejecutar el código fuera de los contenedores, usa Python 3.12, Node.js 22,
SQL Server y ODBC Driver 18 for SQL Server. Son las versiones de Python y Node.js
utilizadas por las imágenes y los workflows del proyecto.

Puedes mantener SQL Server en Docker después de preparar el `.env` de la raíz:

```sh
docker compose up -d sqlserver
```

### Backend

Desde la raíz, en PowerShell, copia el ejemplo si todavía no existe:

```powershell
Copy-Item backend/.env.example backend/.env
```

En `backend/.env`, configura `DB_HOST=localhost`, `DB_PORT=1433` y
`DB_PASSWORD` con el mismo valor de `MSSQL_SA_PASSWORD` usado por SQL Server.
Ajusta también `DB_NAME` y `DB_USER` a esa instancia, y configura los secretos,
`ADMIN_*` y `CORS_ORIGINS`. Mantén `AUTO_CREATE_TABLES=false`.

La ejecución local lee `backend/.env` cuando se inicia desde `backend`; el
`.env` de la raíz configura Docker Compose.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m app.database.bootstrap
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

En Linux o macOS, copia el ejemplo con `cp` y crea el entorno virtual con
`python3 -m venv .venv`. Utiliza `.venv/bin/python` para instalar las dependencias,
inicializar la base y ejecutar la API.

### Frontend

En otra terminal, desde la raíz, copia el ejemplo si todavía no existe:

```powershell
Copy-Item frontend/.env.example frontend/.env
cd frontend
npm ci
npm start
```

En Linux o macOS, sustituye `Copy-Item` por `cp`. El ejemplo del frontend utiliza
`REACT_APP_API_URL=http://localhost:8000/api/v1` para comunicarse directamente
con la API local. Reinicia `npm start` si cambias esa configuración.

## Pruebas y validación

### Backend

Desde `backend`, con el entorno virtual anterior:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

En Linux o macOS, usa `.venv/bin/python -m pytest -q`. Las pruebas emplean SQLite
en memoria y datos independientes; no requieren una instancia de SQL Server.
También puedes ejecutarlas en Docker siguiendo las
[instrucciones de pruebas aisladas](backend/README.md#pruebas-aisladas).

### Frontend

Desde `frontend`:

```sh
npm ci
npm test -- --watchAll=false --runInBand
npm run build
```

### Integración y navegador

Desde la raíz, inicia el entorno desechable. Usa contenedores separados, sin el
volumen de la aplicación, y los puertos locales 13000 y 18000:

```sh
docker compose -p riskops-ci -f docker-compose.test.yml up --build -d --wait --wait-timeout 180
docker compose -p riskops-ci -f docker-compose.test.yml exec -T backend python -m app.database.bootstrap
```

Los scripts requieren Node.js 22; la prueba de navegador también requiere Chrome.
En PowerShell:

```powershell
$env:SMOKE_ALLOW_WRITES = 'true'
node scripts/smoke-system.cjs
$env:CHROME_BIN = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node scripts/smoke-browser.cjs
```

Ajusta `CHROME_BIN` a la ubicación de Chrome en tu equipo. En Linux:

```sh
SMOKE_ALLOW_WRITES=true node scripts/smoke-system.cjs
SMOKE_ALLOW_WRITES=true node scripts/smoke-browser.cjs
```

En Linux, el navegador se busca como `google-chrome`; puedes indicar otro
ejecutable mediante `CHROME_BIN`. Los scripts crean y eliminan datos de prueba y
restringen las escrituras a la API local del puerto 18000.

Al terminar, elimina el entorno de pruebas:

```sh
docker compose -p riskops-ci -f docker-compose.test.yml down --volumes --remove-orphans
```

GitHub Actions ejecuta las pruebas del backend, las pruebas y compilación del
frontend, y la integración con SQL Server desde una base vacía. Los workflows se
ejecutan en cada push, en pull requests a `main` o `develop` y de forma manual.
Consulta el [alcance de las comprobaciones y el mantenimiento de dependencias](docs/validation.md).

## Estructura y documentación

```text
backend/                 API, modelos, migraciones, datos iniciales y pruebas
frontend/                Interfaz React, configuración de Nginx y pruebas
docs/                    Arquitectura, validación y guías de contribución
scripts/                 Comprobaciones de integración y navegador
.github/workflows/       Pipelines de GitHub Actions
docker-compose.yml       Entorno de la aplicación con SQL Server persistente
docker-compose.test.yml  Entorno desechable de integración
```

- [Backend: inicialización, permisos y contratos de la API](backend/README.md)
- [Arquitectura](docs/architecture/overview.md)
- [Modelo de datos](docs/diagrams/er-diagram.md)
- [Validación del sistema](docs/validation.md)
- [Flujo de trabajo con Git](docs/git-workflow.md)
- [Convención de commits](docs/commit-convention.md)
