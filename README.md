# TP2 — Módulos integrados de Node.js

Trabajo práctico de exploración de la **librería estándar de Node.js**.

---

## Estructura del proyecto

```
TP2/
├── README.md              ← Este archivo
│
├── Ejemplos/              ← Un script aislado por módulo
│   ├── events-ejemplo/
│   ├── fs-ejemplo/
│   ├── http-ejemplo/
│   ├── os-ejemplo/
│   └── path-ejemplo/
│
└── Experimento/           ← Los módulos integrados en un servidor real
    ├── server.mjs
    ├── terminal.js
    └── avisos.txt
```

---

## Ejemplos

Cada subcarpeta de `Ejemplos/` contiene un `index.mjs` independiente que
demuestra un módulo específico en su forma más directa, sin servidor ni
interfaz. Se ejecutan uno por uno con `node index.mjs` desde su carpeta.

| Carpeta          | Módulo   | Qué demuestra                                             |
|------------------|----------|-----------------------------------------------------------|
| `events-ejemplo` | `events` | Crear un `EventEmitter`, emitir eventos y suscribirse     |
| `fs-ejemplo`     | `fs`     | Leer y escribir archivos de forma asíncrona con callbacks |
| `http-ejemplo`   | `http`   | Levantar un servidor HTTP mínimo y responder peticiones   |
| `os-ejemplo`     | `os`     | Leer CPU, RAM, red, usuario y uptime del sistema          |
| `path-ejemplo`   | `path`   | Construir y descomponer rutas de archivos portables       |

---

## Experimento

`Experimento/` integra los módulos anteriores en un servidor HTTP completo
con interfaz de terminal estilo **Fallout**. Ideado con el fin de explorar
el uso de los diferentes módulos. Los datos son 100% reales y
leídos en tiempo de ejecución, sin valores fijos, salvo avisos.

### Archivos

| Archivo        | Rol                                                             |
|----------------|-----------------------------------------------------------------|
| `server.mjs`   | Servidor HTTP + rutas + HTML/CSS generados dinámicamente        |
| `terminal.js`  | Script cliente: typewriter, audio CRT y navegación por teclado |
| `avisos.txt`   | Único archivo de contenido estático, leído con `fs`            |

### Cómo ejecutar

```bash
cd Experimento
node server.mjs
```

Abrir el navegador en **http://localhost:3000**

> Requiere Node.js v16 o superior.
> El puerto es configurable: `PORT=8080 node server.mjs`

### Módulos que usa y para qué

| Módulo  | Uso en el experimento                                                |
|---------|----------------------------------------------------------------------|
| `http`  | Servidor HTTP nativo — maneja rutas y sirve HTML, JS y JSON          |
| `fs`    | Lee `avisos.txt` y sirve `terminal.js` al navegador                  |
| `os`    | CPU en tiempo real (muestreo de `os.cpus()`), RAM, red, usuario      |
| `path`  | Construye rutas absolutas portables para `fs.readFile`               |
| `url`   | Convierte `import.meta.url` en `__dirname` para módulos ES (`.mjs`)  |

### Rutas disponibles

| URL          | Contenido                                             |
|--------------|-------------------------------------------------------|
| `/`          | Pantalla de inicio con CPU y RAM en tiempo real       |
| `/avisos`    | Contenido de `avisos.txt`                             |
| `/sistema`   | Diagnóstico completo: CPU, RAM, red, uptime, proceso  |
| `/registros` | Log de accesos HTTP de la sesión actual               |
| `/api/stats` | Todos los datos del sistema en JSON                   |

---

## Módulos — referencia rápida

### `events`

Base del sistema de eventos de Node.js. `http`, `fs` y `stream` lo usan
internamente. Permite crear objetos que emiten y escuchan eventos propios.

```js
import { EventEmitter } from 'events';

const emisor = new EventEmitter();
emisor.on('dato', (valor) => console.log('Recibido:', valor));
emisor.emit('dato', 42);
```

---

### `fs`

Lee y escribe el sistema de archivos. La versión asíncrona con callbacks
no bloquea el hilo principal mientras espera el disco.

```js
import fs from 'fs';

fs.readFile('./avisos.txt', 'utf8', (err, data) => {
    if (err) { console.error(err); return; }
    console.log(data);
});
```

---

### `http`

Crea servidores web sin frameworks. Recibe cada petición como `req`
y responde con `res`.

```js
import http from 'http';

http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('OK');
}).listen(3000);
```

---

### `os`

Expone datos del sistema en tiempo real.

```js
import os from 'os';

os.platform()          // 'win32' en Windows (siempre, ver nota)
os.arch()              // 'x64', 'arm64', etc.
os.freemem()           // bytes de RAM libre
os.cpus()              // array de núcleos con tiempos acumulados
os.userInfo().username // usuario actual del SO
```

> **Nota `win32`:** `os.platform()` devuelve `'win32'` en cualquier versión
> de Windows, independientemente de la arquitectura. Es un identificador
> interno heredado de Chromium/V8. La arquitectura real está en `os.arch()`.
>
> **Nota `loadavg`:** `os.loadavg()` devuelve `[0, 0, 0]` en Windows porque
> el kernel NT no expone ese dato. El experimento lo reemplaza con el
> porcentaje de inactividad calculado desde `os.cpus()`.

---

### `path`

Construye y descompone rutas de forma portable entre sistemas operativos.
Windows usa `\`; Unix usa `/`. `path.join` resuelve la diferencia.

```js
import path from 'path';

path.join('/proyecto', 'data', 'file.txt')  // /proyecto/data/file.txt
path.dirname('./data/file.txt')             // './data'
path.basename('./data/file.txt', '.txt')    // 'file'
path.extname('./data/file.txt')             // '.txt'
```

---

### `url` *(usado en el experimento, sin carpeta ejemplo propia)*

En módulos ES (`.mjs`), `__dirname` no existe como en CommonJS.
`fileURLToPath` convierte la URL del módulo actual en una ruta del sistema.

```js
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
```

---

## Licencia

Proyecto de aprendizaje. Sin licencia formal.