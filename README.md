# Sistema Predictivo de Riesgo de Incendios Forestales (Región de Valparaíso)

Sistema full-stack modular impulsado por Machine Learning diseñado para evaluar en tiempo real el nivel de peligro meteorológico de ignición y propagación de incendios forestales (`BAJO`, `MEDIO`, `ALTO`) en la Región de Valparaíso, Chile, integrando datos de 17 estaciones meteorológicas automáticas oficiales (EMAS) y 90 días de registros históricos de CONAF.

---

## Arquitectura del Sistema

El proyecto está diseñado bajo una arquitectura de **8 microservicios contenerizados** y orquestados bajo un patrón orientado a eventos:

- **Frontend y API Gateway (`frontend-nginx`):** React 19 + Vite 8 con interfaz interactiva basada en Leaflet/OpenStreetMap, servido mediante Nginx con *rate limiting*, cabeceras OWASP y resolución DNS dinámica.
- **API de Riesgo (`api-riesgo`):** FastAPI (Python 3.11) *stateless* que valida entradas con Pydantic y ejecuta el pipeline de Machine Learning (`StandardScaler` + `SVC` lineal, $C=5.0$) serializado en `modelo_riesgo_valparaiso.joblib` para predecir niveles de riesgo y probabilidades calibradas.
- **API de Datos y Seguridad (`api-datos`):** FastAPI (Python 3.11) encargada de la autenticación JWT, control de acceso por roles (`Operador` y `Administrador`), consulta de estaciones/CONAF y consumo asíncrono desde RabbitMQ.
- **Bus de Mensajería (`rabbitmq`):** RabbitMQ 3.13 con cola durable (`eventos_riesgo_incendios`) que desacopla la inferencia en tiempo real de la persistencia en disco.
- **Base de Datos (`db`):** PostgreSQL 15 Alpine con volumen persistente para estaciones, registros históricos CONAF, historial de predicciones y usuarios.
- **Observabilidad (`prometheus`, `grafana`, `cadvisor`):** Recolección de métricas de contenedores a nivel de kernel y endpoints `/metrics` en tiempo real.

```text
                  +-----------------------------------+
                  |      Usuario (Navegador Web)      |
                  +-----------------------------------+
                                    |
                                    v (HTTP / Port 8081)
                  +-----------------------------------+
                  |       Nginx (Gateway / Proxy)     |
                  +-----------------------------------+
                        /           |           \
                       /            |            \
                      v             v             v
          +---------------+  +--------------+  +--------------+
          | Frontend React|  |  API Riesgo  |  |  API Datos   |
          | (Vite Static) |  | (SVC Lineal) |  | (JWT / CRUD) |
          +---------------+  +--------------+  +--------------+
                                    |                 ^   |
                                    v                 |   |
                             +--------------+         |   |
                             | RabbitMQ 3.13|---------+   |
                             | (Cola AMQP)  |             |
                             +--------------+             v
                                                   +--------------+
                                                   | PostgreSQL 15|
                                                   +--------------+
```

---

## Tecnologías Utilizadas

- **Lenguajes:** JavaScript (ES6+), Python 3.11, SQL.
- **Frontend:** React 19, Vite 8, Leaflet / React-Leaflet, CSS3.
- **Backend y Ciencia de Datos:** FastAPI, Uvicorn, Pydantic, Pandas, NumPy, Scikit-learn, Joblib, Psycopg, PyJWT.
- **Persistencia y Mensajería:** PostgreSQL 15, RabbitMQ 3.13 (AMQP).
- **Observabilidad y DevOps:** Prometheus, Grafana, cAdvisor, Docker, Docker Compose, Nginx, GitHub Actions (CI/CD), Kubernetes (K8s).

---

## Estructura del Repositorio

```text
incendios-ia/
├── .github/
│   └── workflows/
│       └── ci.yml                          # Pipeline de Integración Continua (GitHub Actions)
├── k8s/                                    # Manifiestos de despliegue para Kubernetes
│   ├── apis.yaml                           # Deployments y Services para API Riesgo y API Datos
│   ├── db.yaml                             # Deployment, PVC y Service para PostgreSQL
│   └── frontend.yaml                       # Deployment y Service (LoadBalancer) para el Frontend
├── frontend/                               # Aplicación de React + Vite
│   ├── src/
│   │   ├── components/                     # Vistas de Login/Registro, Mapa, Calculadora y Panel Admin
│   │   ├── App.jsx                         # Orquestador visual y control de rutas por rol
│   │   └── main.jsx
│   ├── Dockerfile                          # Multi-stage build (Node + Nginx)
│   ├── nginx.conf                          # Configuración de Gateway, Rate Limiting y OWASP
│   └── package.json
├── src/                                    # Código fuente de las APIs (api-riesgo y api-datos)
├── entrenamiento_modelo.ipynb              # Pipeline reproducible de auditoría, EDA y entrenamiento
├── modelo_riesgo_valparaiso.joblib         # Pipeline entrenado serializado (StandardScaler + SVC Lineal)
├── estaciones_valparaiso_riesgo.csv        # Dataset georreferenciado de las 17 estaciones de Valparaíso
├── conaf_valparaiso_historico.csv          # Serie histórica limpia de incendios (90 días CONAF)
├── metadatos_modelo_valparaiso.json        # Trazabilidad técnica, hiperparámetros y métricas del modelo
├── test_10_pasos.ps1                       # Suite automatizada de validación integral (10 pruebas)
├── docker-compose.yml                      # Orquestación de los 8 servicios
├── Dockerfile.api                          # Imagen base Python Slim para las APIs FastAPI
├── requirements.txt                        # Dependencias de Python
└── README.md                               # Documentación del proyecto
```

---

## Pipeline de Entrenamiento del Modelo de IA

El repositorio incluye los artefactos serializados listos para operar (`modelo_riesgo_valparaiso.joblib`, `estaciones_valparaiso_riesgo.csv`, `conaf_valparaiso_historico.csv` y `metadatos_modelo_valparaiso.json`), por lo que no es necesario reentrenar para levantar el sistema.

Para actualizar el modelo con nuevos registros, ejecute `entrenamiento_modelo.ipynb`:

1. **Instalación de dependencias:**
```bash
pip install -r requirements.txt
```

2. **Ejecución secuencial (`Run All`):**
El notebook ejecuta un flujo estructurado en 7 etapas: auditoría y filtrado de estaciones oficiales (aislando las 17 estaciones con sensores físicos completos), integración con CONAF, selección estadística de los 3 predictores clave (`TEMP_MED`, `HUMEDAD_REL`, `VEL_VIENTO`), validación cruzada estratificada (`StratifiedKFold`) con `GridSearchCV` para el clasificador **SVC Lineal (`C=5.0`)** y exportación de artefactos.

---

## Guía de Ejecución Local

### Prerrequisitos

- Docker Desktop instalado y en ejecución.
- Git.

### 1. Clonar el Repositorio

```bash
git clone https://github.com/Fernando-du/incendios-ia.git
cd incendios-ia
```

### 2. Despliegue con Docker Compose (Recomendado)

Para construir las imágenes y levantar los 8 servicios orquestados:

```bash
docker compose up --build -d
```

Una vez iniciados los contenedores, accede a los servicios desde el navegador:
- **Aplicación Web (Gateway Nginx):** `http://localhost:8081`
- **Swagger UI — API Riesgo:** `http://localhost:8000/docs`
- **Swagger UI — API Datos:** `http://localhost:8001/docs`
- **RabbitMQ Management:** `http://localhost:15672`
- **Prometheus:** `http://localhost:9090`
- **Grafana:** `http://localhost:3000`

### 3. Verificar Estado y Ejecutar Suite de Pruebas

```bash
docker compose ps
./test_10_pasos.ps1
```

---

## Despliegue en Kubernetes (K8s)

El proyecto cuenta con manifiestos listos para clústeres K8s locales (Docker Desktop / Minikube) bajo el namespace `incendios-ia`:

```bash
kubectl apply -f k8s/
kubectl get pods -n incendios-ia
kubectl get services -n incendios-ia
```

---

## Pipeline de Integración Continua (CI/CD)

El flujo configurado en `.github/workflows/ci.yml` ejecuta automáticamente ante cada `push` o `pull_request` a `main` o `master`:

1. Checkout del código fuente y artefactos del modelo.
2. Configuración de Docker Buildx.
3. Construcción de imágenes multi-contenedor (`docker compose build`).
4. Levantamiento y verificación de salud de los servicios (`docker compose up -d`).

---

## Uso de la Aplicación

1. **Acceso y Autenticación (JWT):** Ingresa a `http://localhost:8081` e inicia sesión (o registra una cuenta nueva). El backend asigna automáticamente la vista según el rol del usuario (`Operador` o `Administrador`).
2. **Vista Operador (Mapa y Predictor):** Explora las 17 estaciones meteorológicas oficiales georreferenciadas en la Región de Valparaíso (codificadas por color según su peligro) y selecciona cualquier localidad para consultar en tiempo real sus variables oficiales (`TEMP_MED`, `HUMEDAD_REL`, `VEL_VIENTO`) y el diagnóstico probabilístico del modelo **SVC Lineal**.
3. **Vista Administrador (Panel Regional y Simulador):** Accede al ranking ordenado de las 17 estaciones, filtra por localidad o nivel de riesgo, utiliza el **Simulador de Escenarios Extremos** (ajustando variables manualmente o simulando olas de calor) y exporta reportes filtrados en formato **CSV**.
