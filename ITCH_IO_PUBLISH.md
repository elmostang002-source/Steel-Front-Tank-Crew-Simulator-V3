# Publicar Steel Front en itch.io (HTML5)

## 1. Generar el paquete listo para itch.io
Ejecuta:
```bash
npm run build:itch
```
Esto compila el juego con rutas relativas (`./assets/...`) y genera el archivo listo para subir en:
- `dist/steel-front-itch.zip` (con `index.html` directamente en la raíz del `.zip`).

## 2. Configuración recomendada en itch.io
Al crear o editar tu proyecto en itch.io:
1. **Kind of project:** `HTML`
2. **Uploads:** Sube `dist/steel-front-itch.zip` y marca la casilla **"This file will be played in the browser"**.
3. **Embed options:**
   - **Viewport dimensions:** `1280 × 720` (relación 16:9)
   - **Fullscreen button:** Activado (`ON`)
   - **Automatically start on page load:** Opcional (recomendado `OFF` para que el audio WebAudio se desbloquee con el clic inicial del jugador)
   - **SharedArrayBuffer support:** No es necesario (`OFF`)
4. **Audio en hosting estático:** Los efectos de motor, cañones, recarga, impactos y clics de radio funcionan 100% en el navegador con WebAudio sin requerir servidor backend.

## 3. Controles clave para la página del juego
- `Z`: Cambiar de puesto de tripulación (Comandante, Artillero, Cargador, Conductor, Radio)
- `WASD` + Ratón: Torreta / Conducción directa (`Y`)
- `F`: Disparar cañón · `G`: Ametralladora coaxial / M2 .50 · `R`: Cambiar AP / HE
- `H`: Escotilla · `B`: Prismáticos · `E`: Mira óptica (TZF 9b / TMFD-7) · `M`: Mapa del Frente
- `O`: Apagar / encender motor · `V`: Acampar en vivac con aliados · `U`: Reparar · `K`: Bail out · `P`: Modo Foto
