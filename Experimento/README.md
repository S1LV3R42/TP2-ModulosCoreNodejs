# VAULT-TEC TERMINAL

### Un servidor HTTP temático de Fallout construido con la librería estándar de Node.js

```
 ██╗   ██╗ █████╗ ██╗   ██╗██╗  ████████╗      ████████╗███████╗ ██████╗
 ██║   ██║██╔══██╗██║   ██║██║  ╚══██╔══╝      ╚══██╔══╝██╔════╝██╔════╝
 ██║   ██║███████║██║   ██║██║     ██║            ██║   █████╗  ██║
 ╚██╗ ██╔╝██╔══██║██║   ██║██║     ██║            ██║   ██╔══╝  ██║
  ╚████╔╝ ██║  ██║╚██████╔╝███████╗██║            ██║   ███████╗╚██████╗
   ╚═══╝  ╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚═╝            ╚═╝   ╚══════╝ ╚═════╝
```

---

## ¿Qué es esto?

Un servidor HTTP completo con interfaz de terminal estilo **Fallout** que muestra datos
reales del sistema en tiempo real. El proyecto es un experimento para aprender y practicar
los **módulos integrados de Node.js** sin usar ningún paquete de npm.

**Cero dependencias externas.** Todo es `stdlib`.

---

## Estructura de archivos

```
vault-tec-terminal/
├── server.mjs      ← Servidor HTTP + lógica + HTML/CSS generados en servidor
├── terminal.js     ← Motor cliente: typewriter, audio CRT, navegación por teclado
├── avisos.txt      ← Archivo de avisos leído con fs (el único dato "fijo")
└── README.md       ← Este archivo
```

---

## Cómo ejecutar

```bash
node server.mjs
```

Luego abrir el navegador en: **<http://localhost:3000>**

> Requiere Node.js v16 o superior (usa módulos ES con `import`).
> El puerto se puede cambiar con la variable de entorno `PORT`:
>
> ```bash
> PORT=8080 node server.mjs
> ```

---

## Módulos de Node.js utilizados

Este proyecto es un ejercicio práctico de cinco módulos de la librería estándar.
Cada uno cumple un rol específico y bien delimitado:

---

### `http` — Servidor web nativo

El módulo `http` permite crear un servidor web sin Express ni ningún framework.

```js
import http from 'http';

const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>Hola</h1>');
});

server.listen(3000);
```

**En este proyecto:** `requestHandler` recibe cada petición HTTP, inspecciona
`req.url` para decidir qué módulo mostrar, y responde con `res.writeHead()` +
`res.end()` con el HTML generado en el servidor.

El patrón es:

```
Petición → req.url → match de ruta → generar contenido → res.end(html)
```

---

### `fs` — Sistema de archivos

El módulo `fs` (File System) permite leer y escribir archivos del disco.

```js
import fs from 'fs';

// Lectura asíncrona con callback
fs.readFile('./avisos.txt', 'utf8', (err, data) => {
    if (err) { console.error(err); return; }
    console.log(data);
});

// También sirve el archivo terminal.js a los clientes:
fs.readFile('./terminal.js', (err, data) => {
    res.writeHead(200, { 'Content-Type': 'application/javascript' });
    res.end(data);
});
```

**En este proyecto:** Se usa para dos cosas:

1. Leer `avisos.txt` en la ruta `/avisos` y mostrar su contenido en el terminal.
2. Servir `terminal.js` al navegador cuando se pide la ruta `/terminal.js`.

---

### `os` — Sistema operativo

El módulo `os` expone información del sistema operativo y el hardware en tiempo real.

```js
import os from 'os';

os.platform()         // 'win32' | 'darwin' | 'linux' | ...
os.arch()             // 'x64' | 'arm64' | 'ia32' | ...
os.hostname()         // nombre del equipo en la red
os.release()          // versión del kernel / SO
os.totalmem()         // bytes de RAM total
os.freemem()          // bytes de RAM libre
os.cpus()             // array con info de cada núcleo
os.loadavg()          // carga promedio [1m, 5m, 15m] (Unix; 0 en Windows)
os.uptime()           // segundos desde que se inició el SO
os.networkInterfaces()// interfaces de red con IPs y MACs
os.userInfo()         // usuario actual del SO
```

**Nota importante — `win32`:**
`os.platform()` devuelve `'win32'` en **todos** los Windows (10, 11, 64 bits, etc.).
Es un identificador interno heredado del proyecto Chromium/V8, no indica arquitectura.
La arquitectura real la devuelve `os.arch()` → en tu caso `'x64'` (64-bit).
Por eso el servidor mapea `'win32'` → `'Windows'` y muestra `os.arch()` por separado.

**En este proyecto:** Toda la sección `/sistema` se construye con `os`. El
porcentaje real de CPU se obtiene comparando dos snapshots de `os.cpus()` con un
`setInterval` de 1 segundo, ya que `os.loadavg()` no funciona en Windows.

#### Cómo funciona el muestreo de CPU con `os.cpus()`

`os.cpus()` devuelve para cada núcleo los **tiempos acumulados** en milisegundos
gastados en distintos estados:

```js
[
  {
    model: 'Intel Core i7-...',
    speed: 2400,
    times: { user: 1500000, nice: 0, sys: 300000, idle: 8200000, irq: 5000 }
  },
  // ... un objeto por núcleo
]
```

Tomando dos snapshots separados por 1 segundo y calculando los deltas:

```
uso% = (deltaTotal - deltaIdle) / deltaTotal × 100
```

Esto es exactamente lo que hace `htop`, el Monitor de Actividad de macOS y el
Administrador de Tareas de Windows internamente.

---

### `path` — Rutas de archivos

El módulo `path` manipula rutas de archivos de forma portable entre sistemas
operativos (Windows usa `\`, Unix usa `/`).

```js
import path from 'path';

// Obtener el directorio base de una ruta
path.dirname('./data/example.txt')       // './data'

// Nombre del archivo sin extensión
path.basename('./data/example.txt', '.txt')  // 'example'

// Extensión del archivo
path.extname('./data/example.txt')       // '.txt'

// Construir rutas de forma portable (usa \ o / según el SO)
path.join('/user', 'docs', 'newfile.txt')  // '/user/docs/newfile.txt'
```

**En este proyecto:** Se usa para construir la ruta absoluta de `avisos.txt` y
`terminal.js` sin importar desde qué directorio se ejecute `node server.mjs`:

```js
const RUTA_AVISOS = path.join(__dirname, 'avisos.txt');
```

Usar `path.join` en lugar de concatenar strings garantiza que funcione igual
en Windows (`C:\proyecto\avisos.txt`) y en Linux/macOS (`/home/user/avisos.txt`).

---

### `url` — URLs y rutas de módulos ES

En módulos ES (`.mjs`), `__dirname` y `__filename` no existen como en CommonJS (`.js`).
El módulo `url` proporciona `fileURLToPath` para obtener la ruta real del archivo:

```js
import { fileURLToPath } from 'url';
import path from 'path';

// ESM equivalente a __dirname de CommonJS:
const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
```

`import.meta.url` es una URL del tipo `file:///C:/proyecto/server.mjs` (Windows)
o `file:///home/user/proyecto/server.mjs` (Unix). `fileURLToPath` la convierte
a la ruta del sistema de archivos local que necesita `path.join`.

**En este proyecto:** Sin este par `url` + `path`, el servidor no podría encontrar
`avisos.txt` ni `terminal.js` cuando se ejecuta desde un directorio diferente.

---

## Módulo del cliente: `terminal.js`

El archivo `terminal.js` se sirve al navegador y usa **Web Audio API** para
reproducir el sonido característico de los terminales de Fallout.

### Arquitectura del beep Fallout

El sonido se compone de dos capas simultáneas generadas en tiempo real:

```
CAPA 1:  OsciladorCuadrado(820Hz) → BiquadFilter(lowpass, 1650Hz) → GainNode
CAPA 2:  BufferSource(ruido 3ms)  → BiquadFilter(bandpass, 902Hz) → GainNode
                                                                       ↓
                                                              AudioContext.destination
```

- **Capa 1:** La onda cuadrada genera los armónicos impares del tono electrónico.
  El filtro pasa-bajo a 1650 Hz recorta los armónicos muy agudos, replicando cómo
  los altavoces de baja potencia de los terminales CRT degradaban las frecuencias.

- **Capa 2:** 3 ms de ruido blanco con decay cúbico integrado en los propios
  samples del buffer (sin necesitar un `GainNode` extra). Solo se percibe como
  el "clic" del transiente de ataque físico de la tecla.

### Sonidos del sistema

| SFX         | Frecuencia     | Tipo       | Uso                              |
|-------------|---------------|------------|----------------------------------|
| `char`      | 820 Hz         | square+LPF | Cada carácter de texto normal    |
| `box`       | 607 Hz         | square+LPF | Caracteres de caja: ╔ ═ ║ ...    |
| `enter`     | 210 Hz / 70ms  | square+LPF | Salto de línea                   |
| `navFocus`  | 640→430 Hz     | square     | Al enfocar un enlace de nav      |
| `confirm`   | 300→480→300 Hz | square     | ENTER en enlace (confirmación)   |
| `boot`      | 260→420 Hz     | square     | Al cargar una nueva página       |
| `error`     | 320→220→140 Hz | sawtooth   | Páginas de error 404/500         |

---

## Rutas del servidor

| Ruta          | Descripción                                           |
|---------------|-------------------------------------------------------|
| `/`           | Pantalla de inicio con estado de CPU y RAM            |
| `/avisos`     | Contenido de `avisos.txt` leído con `fs`              |
| `/sistema`    | Diagnóstico completo: CPU, RAM, red, uptime, proceso  |
| `/registros`  | Log de accesos HTTP de la sesión actual               |
| `/terminal.js`| Sirve el script cliente al navegador                  |
| `/api/stats`  | Datos del sistema en formato JSON (para uso externo)  |

---

## Diseño visual

La interfaz replica la estética de los terminales de **Fallout 3 / New Vegas**:

- **Tipografía:** Share Tech Mono (Google Fonts) — monoespaciada con carácter retro
- **Colores:** tres tonos de verde separados por función:
  - `#00ff41` → brillo CRT máximo (bordes, cursor, barras de progreso)
  - `#00cc33` → texto interactivo (labels, módulo activo)
  - `#00b830` → texto de cuerpo (contenido principal sin `text-shadow`)
- **Scanlines:** `repeating-linear-gradient` animado que se desplaza 100vh
- **Flicker:** overlay de opacidad variable a 7fps simulando el phosphor
- **Nav hover:** ámbar `#ffb000` sobre fondo oscuro — contraste inequívoco sin
  confundirse con el verde del contenido

> **Por qué el cuerpo no tiene `text-shadow`:**
> Aplicar `text-shadow: 0 0 5px #00ff41` a todo el texto en secciones densas
> hace que el brillo de cada línea ilumine la siguiente, haciéndolas ilegibles.
> El glow CRT se reserva para bordes, cursores y elementos puntuales.

---

## Variables de entorno

| Variable | Default | Descripción               |
|----------|---------|---------------------------|
| `PORT`   | `3000`  | Puerto en el que escucha  |

---

## Licencia

Proyecto de aprendizaje. Sin licencia formal.
VAULT-TEC CORPORATION © — "Construyendo un mañana mejor™"
