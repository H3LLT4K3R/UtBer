# UtBer

Aplicación de movilidad para consultar rutas, combis y unidades con ubicación GPS compartida. La interfaz usa Expo, React Native y Expo Router; el backend local recibe las posiciones de los conductores y las publica en el mapa.

## Probar en una computadora

Instala las dependencias y arranca la app junto con la API:

```powershell
npm install
npm run dev
```

La API queda en el puerto 4000 y Expo inicia el servidor de desarrollo en la red local.

## Probar el GPS con un teléfono

1. Conecta la computadora y el teléfono a la misma red Wi-Fi.
2. Abre Expo Go en el teléfono y escanea el QR que aparece al ejecutar `npm run dev`.
3. En UtBer, entra a **Más → Conduzco una combi**. Elige ruta y unidad, toca **Iniciar recorrido** y permite el acceso a la ubicación precisa mientras se usa la app.
4. Abre **Mapa** en el mismo teléfono para ver el marcador en movimiento. También puedes abrir el mapa en otro dispositivo conectado a la misma red.

Expo Go detecta la IP local de la computadora y la usa para hablar con la API. Si aparece **GPS local · sin servidor**, confirma que ambos dispositivos estén en la misma Wi-Fi y que Windows permita conexiones entrantes de Node.js en el puerto 4000. Si la detección automática no funciona, configura manualmente la IP de la computadora en PowerShell:

```powershell
$env:EXPO_PUBLIC_API_URL="http://192.168.1.100:4000"
npm run dev
```

Sustituye la dirección por la IPv4 de la computadora (puedes verla con `ipconfig`). Mantén UtBer abierta durante el recorrido; el modo actual comparte la ubicación mientras la app está en primer plano. El mapa consulta nuevas posiciones cada tres segundos y una señal desaparece si deja de actualizarse durante 30 segundos.

Las rutas y unidades iniciales son datos de demostración. El marcador GPS muestra la ubicación real del teléfono que inicia el recorrido; todavía no hay trazos oficiales de las rutas de combi.

## Ejecutar la versión web con Docker

```powershell
docker compose up --build -d
```

Abre [http://localhost:8081](http://localhost:8081). Nginx sirve la web y reenvía las solicitudes `/api` al backend. Para apagar los contenedores:

```powershell
docker compose down
```
