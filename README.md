

```markdown
# Sistema Predictivo de Riesgo de Incendios Forestales (Región de Valparaíso)

Sistema full-stack modular impulsado por Machine Learning diseñado para evaluar el nivel de peligro meteorológico de ignición y propagación de incendios forestales (`BAJO`, `MEDIO`, `ALTO`) en la Región de Valparaíso, Chile, integrando datos de estaciones meteorológicas automáticas y registros históricos oficiales de CONAF.

---

## Arquitectura del Sistema

El proyecto está diseñado bajo una arquitectura de microservicios contenerizados y orquestados, compuesta por los siguientes módulos:

- **Frontend:** React 19 + Vite 8 con interfaz interactiva basada en Leaflet para la visualización geográfica de las estaciones de Valparaíso, análisis histórico y calculadora meteorológica.
- **API de Riesgo (IA):** FastAPI (Python 3.11) que expone el pipeline de Machine Learning (`StandardScaler` + `SVC` lineal, $C=5.0$) serializado en `modelo_riesgo_valparaiso.joblib` para predecir niveles de riesgo (`BAJO`, `MEDIO`, `ALTO`) y sus probabilidades posteriores.
- **API de Datos:** FastAPI (Python 3.11) encargada de la ingesta, procesamiento y consulta de datos meteorológicos georreferenciados e historial regional de CONAF.
- **Base de Datos:** PostgreSQL 15 para el almacenamiento relacional de registros, estaciones e historial de predicciones.
- **Proxy Inverso y Servidor Web:** Nginx actuando como API Gateway y servidor de archivos estáticos del frontend.
- **Orquestación y CI/CD:** Docker Compose, Kubernetes (K8s) y GitHub Actions.

```text
              +-----------------------------------+
              |      Usuario (Navegador Web)      |
              +-----------------------------------+
                                |
                                v (HTTP / Port 80)
              +-----------------------------------+
              |         Nginx Proxy Inverso       |
              +-----------------------------------+
                    /           |           \
                   /            |            \
                  v             v             v
      +---------------+  +--------------+  +--------------+
      | Frontend React|  |  API Riesgo  |  |  API Datos   |
      | (Vite Static) |  | (Modelo IA)  |  |  (FastAPI)   |
      +---------------+  +--------------+  +--------------+
                                                  |
                                                  v
                                           +--------------+
                                           | PostgreSQL 15|
                                           +--------------+

```

---

## Tecnologías Utilizadas

* **Lenguajes:** JavaScript (ES6+), Python 3.11, SQL.
* **Frontend:** React 19, Vite 8, Leaflet / React-Leaflet, CSS3 / Flexbox / Grid.
* **Backend y Ciencia de Datos:** FastAPI, Uvicorn, Pandas, NumPy, Scikit-learn, Joblib, SQLAlchemy.
* **Base de Datos:** PostgreSQL 15.
* **DevOps e Infraestructura:** Docker, Docker Compose, Nginx, GitHub Actions (CI/CD), Kubernetes (K8s).

---

## Estructura del Repositorio

```text
incendios-ia/
├── .github/
│   └── workflows/
│       └── ci.yml                          # Pipeline de Integración Continua (GitHub Actions)
├── k8s/                                    # Manifiestos de despliegue para Kubernetes
│   ├── apis.yaml                           # Deployments y Services para API Riesgo y API Datos
│   ├── db.yaml                             # Deployment y Service para PostgreSQL
│   └── frontend.yaml                       # Deployment y Service (LoadBalancer) para el Frontend
├── frontend/                               # Aplicación de React + Vite
│   ├── src/
│   │   ├── components/
│   │   │   ├── DashboardPredictor.jsx      # Formulario de calculadora meteorológica y panel de riesgo
│   │   │   └── MapaInteractivo.jsx         # Mapa interactivo Leaflet (estaciones y selección por pin)
│   │   ├── App.jsx                         # Orquestador visual principal
│   │   └── main.jsx
│   ├── Dockerfile                          # Multi-stage build (Node + Nginx)
│   ├── nginx.conf                          # Configuración de proxy para producción
│   └── package.json
├── src/                                    # Código fuente de las APIs en Python
├── entrenamiento_modelo.ipynb              # Pipeline completo de auditoría, EDA y entrenamiento del modelo
├── modelo_riesgo_valparaiso.joblib         # Pipeline entrenado serializado (StandardScaler + SVC Lineal)
├── estaciones_valparaiso_riesgo.csv        # Dataset georreferenciado de las 17 estaciones de Valparaíso
├── conaf_valparaiso_historico.csv          # Serie histórica trimestral limpia de incendios (CONAF)
├── metadatos_modelo_valparaiso.json        # Trazabilidad técnica, hiperparámetros y métricas del modelo
├── docker-compose.yml                      # Orquestación de desarrollo y producción local
├── Dockerfile.api                          # Imagen base para las APIs en FastAPI
├── requirements.txt                        # Dependencias de Python
└── README.md                               # Documentación del proyecto

```

---

## Pipeline de Entrenamiento del Modelo de IA

El repositorio ya incluye los artefactos listos para producción generados por el notebook `entrenamiento_modelo.ipynb` (`modelo_riesgo_valparaiso.joblib`, `estaciones_valparaiso_riesgo.csv`, `conaf_valparaiso_historico.csv` y `metadatos_modelo_valparaiso.json`), por lo que no es obligatorio reentrenar el modelo para levantar la aplicación.

En caso de incorporar nuevos cortes meteorológicos o actualizar el entrenamiento, se debe ejecutar el flujo completo de 15 etapas contenido en `entrenamiento_modelo.ipynb`:

1. **Preparación del entorno Python:**
```bash
pip install -r requirements.txt

```


2. **Ejecución del notebook:**
Abrir `entrenamiento_modelo.ipynb` en Jupyter o VS Code y ejecutar todas las celdas secuencialmente (`Run All`). El pipeline realizará el filtrado geográfico para la Región de Valparaíso, la auditoría de completitud de sensores (aislando las 17 estaciones con registros meteorológicos completos), la construcción del índice físico de peligro de ignición, la validación cruzada estratificada (`StratifiedKFold`) y la exportación actualizada de los 4 artefactos de producción en la raíz del proyecto (o en la ruta configurada para la API de Riesgo).

---

## Guía de Ejecución Local

### Prerrequisitos

* Docker Desktop instalado y en ejecución.
* Git.

### 1. Clonar el Repositorio

```bash
git clone [https://github.com/TU_USUARIO/incendios-ia.git](https://github.com/TU_USUARIO/incendios-ia.git)
cd incendios-ia

```

### 2. Despliegue con Docker Compose (Recomendado)

Para construir las imágenes y levantar todo el stack tecnológico en contenedores aislados (asegurando que los archivos `modelo_riesgo_valparaiso.joblib`, `estaciones_valparaiso_riesgo.csv` y `conaf_valparaiso_historico.csv` estén presentes en el directorio mapeado por las APIs):

```bash
docker compose up --build -d frontend-nginx

```

Una vez completada la construcción, abre el navegador web e ingresa a:
`http://localhost`

### 3. Verificar el Estado de los Contenedores

```bash
docker compose ps

```

---

## Despliegue en Kubernetes (K8s)

El proyecto cuenta con manifiestos listos para entornos K8s locales (Minikube / Docker Desktop K8s) o clústeres en la nube (GKE, EKS, AKS).

Para aplicar las configuraciones en un clúster activo:

```bash
kubectl apply -f k8s/

```

Para verificar los pods y servicios desplegados:

```bash
kubectl get pods
kubectl get services

```

---

## Pipeline de Integración Continua (CI/CD)

El flujo de trabajo configurado en `.github/workflows/ci.yml` ejecuta las siguientes acciones automáticas ante cada `push` o `pull_request` a las ramas `main` o `master`:

1. Checkout automático del código fuente y artefactos del modelo.
2. Configuración del motor Docker Buildx.
3. Construcción de imágenes Docker multi-contenedor (`docker compose build`).
4. Verificación de inicio y salud de los servicios (`docker compose up -d`).

---

## Uso de la Aplicación

1. **Exploración del Dashboard Regional:** Visualiza las estadísticas históricas trimestrales de incendios forestales reportadas por CONAF en la Región de Valparaíso (`conaf_valparaiso_historico.csv`) y el estado meteorológico de las 17 estaciones automáticas activas.
2. **Selección en el Mapa Interactivo:** Haz clic sobre cualquiera de las estaciones georreferenciadas o selecciona un punto mediante pin dentro de la Región de Valparaíso para cargar su ubicación y condiciones ambientales.
3. **Calculadora Meteorológica:** Ingresa o ajusta los tres parámetros físicos requeridos por el modelo:
* **Temperatura Media (`TEMP_MED`, °C)**
* **Humedad Relativa (`HUMEDAD_REL`, %)**
* **Velocidad del Viento (`VEL_VIENTO`, m/s)**


4. **Cálculo de Riesgo:** Presiona el botón **"Calcular Riesgo"** para consultar la API de Riesgo.
5. **Resultado:** La interfaz desplegará la clasificación estimada (`BAJO`, `MEDIO` o `ALTO`) junto con la distribución de probabilidades calculada por el modelo `SVC` lineal.

```

```
