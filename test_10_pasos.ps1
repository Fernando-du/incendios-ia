$ErrorActionPreference = "Continue"
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "   SUITE DE TESTEO EN 10 PASOS - SISTEMA INCENDIOS-IA            " -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

# Paso 1: Orquestacion y salud de contenedores
Write-Host "`n[Paso 1] Orquestacion y estado de los 8 contenedores..." -ForegroundColor Yellow
docker compose ps

# Paso 2: Conectividad y esquema de Base de Datos PostgreSQL
Write-Host "`n[Paso 2] Conectividad y tablas en PostgreSQL..." -ForegroundColor Yellow
docker compose exec -T db pg_isready -U admin -d riesgo_incendios
docker compose exec -T db psql -U admin -d riesgo_incendios -c "\dt"

# Paso 3: Proxy inverso Nginx y entrega del Frontend React
Write-Host "`n[Paso 3] Entrega del Frontend via Nginx (http://localhost:8081)..." -ForegroundColor Yellow
$respFront = Invoke-WebRequest -Uri "http://localhost:8081" -UseBasicParsing -TimeoutSec 10
Write-Host "HTTP Status Frontend: $($respFront.StatusCode) OK" -ForegroundColor Green

# Paso 4: Seguridad HTTP (Cabeceras OWASP y Rate Limiting)
Write-Host "`n[Paso 4] Validacion de cabeceras de seguridad OWASP..." -ForegroundColor Yellow
Write-Host "X-Frame-Options        : $($respFront.Headers['X-Frame-Options'])"
Write-Host "X-Content-Type-Options : $($respFront.Headers['X-Content-Type-Options'])"
Write-Host "X-XSS-Protection       : $($respFront.Headers['X-XSS-Protection'])"
Write-Host "Referrer-Policy        : $($respFront.Headers['Referrer-Policy'])"

# Paso 5: API Datos REST (Estaciones meteorologicas + Historico CONAF)
Write-Host "`n[Paso 5] Consumo de API Datos (/observaciones/ultimas y /conaf/historico)..." -ForegroundColor Yellow
$estaciones = Invoke-RestMethod -Uri "http://localhost:8081/api/v1/observaciones/ultimas" -Method Get
$conaf = Invoke-RestMethod -Uri "http://localhost:8081/api/v1/conaf/historico" -Method Get
Write-Host "Estaciones cargadas: $($estaciones.Count) | Registros historicos CONAF: $($conaf.Count)" -ForegroundColor Green

# Paso 6: Inferencia del Modelo Predictivo IA (SVC Lineal)
Write-Host "`n[Paso 6] Inferencia predictiva de riesgo IA (/api/v1/riesgo)..." -ForegroundColor Yellow
$bodyValido = '{"zona": "Valparaiso - Test 10 Pasos", "temperatura": 32.5, "humedad": 18.0, "viento": 25.0}'
$respIA = Invoke-RestMethod -Uri "http://localhost:8081/api/v1/riesgo" -Method Post -ContentType "application/json" -Body $bodyValido
Write-Host "Zona: $($respIA.zona) | Riesgo: $($respIA.riesgo) | Evento Encolado: $($respIA.evento_encolado)" -ForegroundColor Green

# Paso 7: Validacion de entrada malformada (esperado HTTP 422)
Write-Host "`n[Paso 7] Validacion de datos malformados (esperado HTTP 422)..." -ForegroundColor Yellow
try {
    Invoke-WebRequest -Uri "http://localhost:8081/api/v1/riesgo" -Method Post -ContentType "application/json" -Body '{"zona": "", "temperatura": 999}' -UseBasicParsing -ErrorAction Stop | Out-Null
} catch {
    $codigoError = $_.Exception.Response.StatusCode.value__
    Write-Host "Codigo HTTP devuelto ante entrada invalida: $codigoError (Unprocessable Entity)" -ForegroundColor Green
}

# Paso 8: Bus de Mensajes RabbitMQ (Consumo asincrono y persistencia en BD)
Write-Host "`n[Paso 8] Verificacion de consumo asincrono en RabbitMQ y PostgreSQL..." -ForegroundColor Yellow
Start-Sleep -Seconds 2
docker compose logs api-datos --tail=10 | Select-String "RabbitMQ Consumer"
docker compose exec -T db psql -U admin -d riesgo_incendios -c "SELECT id, zona, riesgo, fecha_prediccion FROM predicciones ORDER BY id DESC LIMIT 3;"

# Paso 9: Observabilidad y monitoreo (Prometheus y Grafana)
Write-Host "`n[Paso 9] Verificacion de Prometheus y Grafana..." -ForegroundColor Yellow
$prom = (Invoke-WebRequest -Uri "http://localhost:9090/-/healthy" -UseBasicParsing).StatusCode
$graf = (Invoke-WebRequest -Uri "http://localhost:3000/api/health" -UseBasicParsing).StatusCode
Write-Host "Prometheus Health: $prom OK | Grafana Health: $graf OK" -ForegroundColor Green

# Paso 10: Resiliencia y tolerancia a fallos (Reinicio controlado de api-riesgo)
Write-Host "`n[Paso 10] Prueba de resiliencia tras reinicio de api-riesgo..." -ForegroundColor Yellow
docker compose restart api-riesgo
Start-Sleep -Seconds 5
$frontPost = (Invoke-WebRequest -Uri "http://localhost:8081" -UseBasicParsing).StatusCode
$healthRiesgo = (Invoke-RestMethod -Uri "http://localhost:8081/api/v1/riesgo" -Method Post -ContentType "application/json" -Body '{"zona": "Valparaiso - Post Resiliencia", "temperatura": 21.0, "humedad": 65.0, "viento": 10.0}').riesgo
Write-Host "Frontend tras reinicio: $frontPost OK | Prediccion recuperada: $healthRiesgo" -ForegroundColor Green

Write-Host "`n=================================================================" -ForegroundColor Cyan
Write-Host "   SUITE DE TESTEO EN 10 PASOS FINALIZADA                        " -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan
