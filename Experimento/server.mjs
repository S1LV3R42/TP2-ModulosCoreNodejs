/**
 * VAULT-TEC TERMINAL — server.mjs
 * ─────────────────────────────────────────────────────────────────────
 * Servidor HTTP construido exclusivamente con la librería estándar de
 * Node.js. Cero dependencias npm.
 *
 * MÓDULOS STDLIB USADOS:
 *   http  — Servidor HTTP nativo
 *   fs    — Lectura del archivo de avisos
 *   os    — Datos del sistema en tiempo real (CPU, RAM, red, usuario)
 *   path  — Resolución de rutas de archivos
 *   url   — Conversión fileURLToPath para __dirname en ESM
 *
 * NOTA SOBRE os.platform() y 'win32':
 *   Node.js hereda los identificadores de plataforma del proyecto
 *   Chromium/V8. En Windows siempre devuelve la cadena 'win32' como
 *   identificador interno, independientemente de que el sistema sea
 *   Windows 10 de 64 bits, Windows 11, etc.
 *   La arquitectura real (x64, arm64, ia32) la proporciona os.arch().
 *   Por eso se mapea 'win32' → 'Windows' y se muestra os.arch() por
 *   separado para evitar la confusión.
 */

import http from 'http';
import fs   from 'fs';
import os   from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// ─────────────────────────────────────────────────────────────
// 1. CONFIGURACIÓN — sin datos personales hardcodeados
// ─────────────────────────────────────────────────────────────
const ARCHIVO_AVISOS = 'avisos.txt';
const PUERTO         = Number(process.env.PORT) || 3000;

// __dirname equivalente para módulos ES (requiere 'url' + 'path')
const __filename  = fileURLToPath(import.meta.url);
const __dirname   = path.dirname(__filename);
const RUTA_AVISOS = path.join(__dirname, ARCHIVO_AVISOS);

// ─────────────────────────────────────────────────────────────
// 2. DATOS DINÁMICOS DEL ENTORNO — todo leído en tiempo de ejecución
// ─────────────────────────────────────────────────────────────

/**
 * Usuario del sistema operativo actual.
 * os.userInfo() lanza excepción en algunos entornos sin /etc/passwd;
 * el catch garantiza que el servidor no se rompa en esos casos.
 */
function getUsuarioSO() {
    try { return os.userInfo().username || 'USUARIO_DESCONOCIDO'; }
    catch { return 'USUARIO_DESCONOCIDO'; }
}

/**
 * Nombre legible del SO a partir del identificador interno de Node.js.
 *
 * os.platform() devuelve el identificador interno de Node/V8:
 *   'win32'  → Windows (siempre, 32 o 64 bits)
 *   'darwin' → macOS
 *   'linux'  → Linux
 *   etc.
 *
 * os.arch() da la arquitectura real del proceso:
 *   'x64'   → 64 bits (x86-64)
 *   'arm64' → ARM 64 bits
 *   'ia32'  → 32 bits (x86)
 */
function getNombreSO() {
    const tabla = {
        win32:   'Windows',
        darwin:  'macOS',
        linux:   'Linux',
        freebsd: 'FreeBSD',
        openbsd: 'OpenBSD',
        android: 'Android',
        sunos:   'SunOS',
    };
    return tabla[os.platform()] ?? os.platform().toUpperCase();
}

function getArquitectura() {
    const tabla = {
        x64:   'x86-64 (64-bit)',
        ia32:  'x86 (32-bit)',
        arm:   'ARM 32-bit',
        arm64: 'ARM 64-bit',
        s390:  'IBM S/390',
        s390x: 'IBM S/390x',
        ppc:   'PowerPC 32-bit',
        ppc64: 'PowerPC 64-bit',
    };
    return tabla[os.arch()] ?? os.arch().toUpperCase();
}

// ─────────────────────────────────────────────────────────────
// 3. CPU REAL — muestreo continuo con os.cpus()
//
//  os.loadavg() en Windows siempre devuelve [0,0,0] porque el kernel
//  de Windows no expone load average al estilo Unix.
//  La solución portable: comparar dos snapshots de os.cpus() —que sí
//  funciona en los tres sistemas— para calcular idle vs active.
// ─────────────────────────────────────────────────────────────

function snapCPU() {
    return os.cpus().reduce(
        (a, c) => {
            a.user  += c.times.user;
            a.nice  += c.times.nice;
            a.sys   += c.times.sys;
            a.idle  += c.times.idle;
            a.irq   += c.times.irq;
            a.total += c.times.user + c.times.nice +
                       c.times.sys  + c.times.idle + c.times.irq;
            return a;
        },
        { user:0, nice:0, sys:0, idle:0, irq:0, total:0 }
    );
}

let _snapAnterior  = snapCPU();
let _cpuTotal      = 0;
let _cpuUsuario    = 0;
let _cpuSistema    = 0;

setInterval(() => {
    const curr = snapCPU();
    const dTot  = curr.total - _snapAnterior.total;
    const dIdle = curr.idle  - _snapAnterior.idle;
    const dUsr  = curr.user  - _snapAnterior.user;
    const dSys  = curr.sys   - _snapAnterior.sys;

    if (dTot > 0) {
        _cpuTotal   = Math.min(100, Math.round(((dTot - dIdle) / dTot) * 100));
        _cpuUsuario = Math.min(100, Math.round((dUsr  / dTot) * 100));
        _cpuSistema = Math.min(100, Math.round((dSys  / dTot) * 100));
    }
    _snapAnterior = curr;
}, 1000);

// ─────────────────────────────────────────────────────────────
// 4. FUNCIONES DE UTILIDAD
// ─────────────────────────────────────────────────────────────

/** Fecha/hora actual del sistema. */
function getFecha() {
    const d   = new Date();
    const mes = ['ENE','FEB','MAR','ABR','MAY','JUN',
                 'JUL','AGO','SEP','OCT','NOV','DIC'][d.getMonth()];
    const p   = n => String(n).padStart(2,'0');
    return `${p(d.getDate())}-${mes}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Uptime del sistema operativo. */
function uptimeSO() {
    const s = Math.floor(os.uptime());
    return `${String(Math.floor(s/3600)).padStart(4,'0')}h `
         + `${String(Math.floor((s%3600)/60)).padStart(2,'0')}m `
         + `${String(s%60).padStart(2,'0')}s`;
}

/** Uptime del proceso Node.js. */
function uptimeProceso() {
    const s = Math.floor(process.uptime());
    return `${String(Math.floor(s/3600)).padStart(3,'0')}h `
         + `${String(Math.floor((s%3600)/60)).padStart(2,'0')}m `
         + `${String(s%60).padStart(2,'0')}s`;
}

/** Estado de la memoria RAM del sistema. */
function getRAM() {
    const tot  = os.totalmem();
    const lib  = os.freemem();
    const uso  = tot - lib;
    const pct  = Math.round((uso / tot) * 100);
    const toMB = b => Math.round(b / 1048576);
    return { totalMB: toMB(tot), usadaMB: toMB(uso), libreMB: toMB(lib), pct };
}

/** Memoria del proceso Node.js. */
function getRAMProceso() {
    const m   = process.memoryUsage();
    const toMB = b => Math.round(b / 1048576);
    return {
        rssMB:     toMB(m.rss),
        heapTotMB: toMB(m.heapTotal),
        heapUsdMB: toMB(m.heapUsed),
        extMB:     toMB(m.external),
    };
}

/** Primera IPv4 no-loopback disponible. */
function getIPLocal() {
    for (const ifaces of Object.values(os.networkInterfaces())) {
        for (const i of ifaces) {
            if (i.family === 'IPv4' && !i.internal) return i.address;
        }
    }
    return '127.0.0.1';
}

/** Todas las interfaces de red con IPv4. */
function getRed() {
    const res = [];
    for (const [nom, ifaces] of Object.entries(os.networkInterfaces())) {
        for (const i of ifaces) {
            if (i.family === 'IPv4') res.push({ nom, ip: i.address, mac: i.mac, loop: i.internal });
        }
    }
    return res;
}

/**
 * Barra de progreso ASCII con indicador de estado.
 * @param {number} pct   0–100
 * @param {number} ancho cantidad de bloques (por defecto 20)
 */
function barra(pct, ancho = 20) {
    const n   = Math.round((Math.min(100, Math.max(0, pct)) / 100) * ancho);
    const ind = pct >= 90 ? ' !!!' : pct >= 75 ? ' ↑↑ ' : ' OK ';
    return `[${'█'.repeat(n)}${'░'.repeat(ancho - n)}] ${String(pct).padStart(3)}%${ind}`;
}

// ─────────────────────────────────────────────────────────────
// 5. REGISTRO DE ACCESOS (en memoria, máx. 100 entradas)
// ─────────────────────────────────────────────────────────────
const ACCESOS = [];

function registrar(url, cod, ip) {
    ACCESOS.unshift({ fecha: getFecha(), url, cod, ip: ip || '---' });
    if (ACCESOS.length > 100) ACCESOS.pop();
}

// ─────────────────────────────────────────────────────────────
// 6. LOGO ASCII — calculado al arrancar el servidor
// ─────────────────────────────────────────────────────────────
const LOGO = `

 ██╗   ██╗ █████╗ ██╗   ██╗██╗  ████████╗      ████████╗███████╗ ██████╗
 ██║   ██║██╔══██╗██║   ██║██║  ╚══██╔══╝      ╚══██╔══╝██╔════╝██╔════╝
 ██║   ██║███████║██║   ██║██║     ██║    ████╗   ██║   █████╗  ██║
 ╚██╗ ██╔╝██╔══██║██║   ██║██║     ██║    ╚═══╝   ██║   ██╔══╝  ██║
  ╚████╔╝ ██║  ██║╚██████╔╝███████╗██║            ██║   ███████╗╚██████╗
   ╚═══╝  ╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚═╝            ╚═╝   ╚══════╝ ╚═════╝`.trim();

// ─────────────────────────────────────────────────────────────
// 7. CSS — VAULT-TEC CRT
//
//  Decisiones de diseño clave:
//  • El texto de cuerpo usa verde medio (#00cc33) SIN text-shadow para
//    que las líneas densas sean legibles. El brillo CRT se reserva para
//    bordes, cabeceras y elementos interactivos.
//  • El hover de navegación usa ámbar (#ffb000) sobre fondo oscuro,
//    no verde sobre verde, para contraste claro e inequívoco.
//  • Las barras de progreso y separadores usan verde brillante
//    (#00ff41) con glow para dar profundidad sin saturar el texto.
// ─────────────────────────────────────────────────────────────
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap');

:root {
    /* Paleta */
    --verde-vivo:   #00ff41;   /* brillo CRT máximo — bordes, cursor, barras */
    --verde-medio:  #00cc33;   /* texto interactivo, labels              */
    --verde-cuerpo: #00b830;   /* texto de contenido principal           */
    --verde-dim:    #007a1f;   /* texto secundario, fechas               */
    --verde-dk:     #003d0f;   /* fondos de panel                        */
    --ambar:        #ffb000;   /* alertas, nav hover                     */
    --ambar-dk:     #7a5500;
    --rojo:         #ff4444;
    --bg:           #060806;   /* fondo total — casi negro con tinte verde*/
    --bg-panel:     #040e04;   /* fondo de paneles                       */
    --bg-nav:       #020902;

    /* Efectos */
    --glow-borde:   0 0 8px #00ff4190, 0 0 20px #00ff4130;
    --glow-cursor:  0 0 6px #00ff41;
    --glow-label:   0 0 4px #00cc3370;
}

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

html, body {
    height: 100%;
    background: var(--bg);
    color: var(--verde-cuerpo);
    font-family: 'Share Tech Mono', 'Courier New', monospace;
    font-size: 13.5px;
    line-height: 1.7;
    overflow-x: hidden;
}

/* ── SCANLINES (CRT) ── */
body::before {
    content: ''; position: fixed; inset: 0; z-index: 9999; pointer-events: none;
    background: repeating-linear-gradient(
        0deg,
        transparent 0px, transparent 2px,
        rgba(0, 255, 65, 0.022) 2px, rgba(0, 255, 65, 0.022) 4px
    );
    animation: scanmove 12s linear infinite;
}

/* ── PHOSPHOR FLICKER ── */
body::after {
    content: ''; position: fixed; inset: 0; z-index: 9998; pointer-events: none;
    animation: flicker 0.14s infinite;
}

@keyframes scanmove { to { background-position: 0 100vh; } }
@keyframes flicker  {
    0%,100% { background: rgba(0,255,65,0.008); }
    45%     { background: rgba(0,255,65,0.006); }
    70%     { background: rgba(0,255,65,0.010); }
}

/* ── WRAPPER ── */
.wrapper {
    max-width: 960px; margin: 0 auto; padding: 16px 20px;
    min-height: 100vh; display: flex; flex-direction: column; gap: 0;
}

/* ── CABECERA ── */
.vt-header {
    border: 1px solid var(--verde-dim);
    border-bottom: 2px solid var(--verde-vivo);
    background: var(--bg-panel);
    padding: 14px 20px 11px;
    box-shadow: var(--glow-borde);
    position: relative;
}

.vt-header .logo {
    display: block; white-space: pre;
    color: var(--verde-vivo);
    text-shadow: 0 0 6px #00ff4160;
    /*
     * FUENTE DEL LOGO — por qué no usa Share Tech Mono:
     * Los caracteres Unicode de bloques (█ ╔ ═ ║ ╗ …) no están incluidos
     * en Share Tech Mono. Cuando el navegador los detecta hace font-fallback
     * a otra fuente del sistema con diferente ancho de carácter, rompiendo
     * la alineación del arte ASCII. Se especifica aquí una pila de fuentes
     * monoespaciadas del sistema con cobertura Unicode completa:
     *   Consolas    → Windows (instalada por defecto desde Vista)
     *   Menlo       → macOS (por defecto desde Snow Leopard)
     *   DejaVu Sans Mono → Linux (cobertura Unicode amplia)
     *   Courier New → fallback universal
     * Todas tienen exactamente el mismo ancho para █ que para A,
     * garantizando que cada fila del arte ASCII esté alineada.
     */
    font-family: 'Consolas', 'Menlo', 'DejaVu Sans Mono', 'Courier New', monospace;
    font-size: 10px; line-height: 1.15; margin-bottom: 10px;
    letter-spacing: 0;
}

.vt-header .sysid {
    color: var(--verde-dim); font-size: 11px; letter-spacing: .06em;
    display: block; margin-bottom: 2px;
}

.vt-header .operador {
    color: var(--verde-medio); font-size: 11.5px;
    text-shadow: var(--glow-label);
}

.vt-header .stamp {
    position: absolute; top: 14px; right: 20px;
    font-size: 11px; color: var(--verde-dim);
    text-align: right; line-height: 1.6;
}

/* ── NAVEGACIÓN ── */
nav {
    border: 1px solid var(--verde-dim);
    border-top: none; border-bottom: none;
    background: var(--bg-nav);
    padding: 6px 18px;
    display: flex; gap: 2px; flex-wrap: wrap; align-items: center;
}

nav a {
    color: var(--verde-dim);
    text-decoration: none;
    padding: 4px 12px;
    border: 1px solid transparent;
    font-size: 12.5px; letter-spacing: .05em;
    transition: color .08s, background .08s, border-color .08s;
}

/* Módulo activo: borde sutil, verde medio */
nav a.active {
    color: var(--verde-medio);
    border-color: var(--verde-dk);
}

/* Hover/Focus: ámbar sobre fondo oscuro — máximo contraste, inconfundible */
nav a:hover,
nav a:focus {
    color: var(--bg);
    background: var(--ambar);
    border-color: var(--ambar);
    text-shadow: none;
    box-shadow: 0 0 8px #ffb00080;
    outline: none;
}

/* ── PANEL PRINCIPAL ── */
main {
    border: 1px solid var(--verde-dim);
    border-top: none;
    background: var(--bg-panel);
    padding: 20px 24px;
    flex: 1;
    box-shadow: var(--glow-borde);
    overflow-y: auto;
    /* Altura máxima: ventana - header - nav - footer aproximados */
    max-height: calc(100vh - 200px);
}

/*
 * #terminal-output: texto de contenido denso — SIN text-shadow.
 * El text-shadow verde en párrafos largos hace que el "phosphor bleed"
 * ilumine las líneas adyacentes y las vuelva ilegibles. Solo se usa
 * en elementos puntuales (cursor, logo, etiquetas).
 */
#terminal-output {
    white-space: pre-wrap;
    word-break: break-word;
    color: var(--verde-cuerpo);
    font-size: 13px;
    line-height: 1.75;
    /* Sin text-shadow en cuerpo principal — legibilidad sobre brillo */
}

/* ── CURSOR PARPADEANTE ── */
.cursor {
    display: inline-block;
    width: 9px; height: 15px;
    background: var(--verde-vivo);
    vertical-align: text-bottom;
    box-shadow: var(--glow-cursor);
    animation: blink 1.1s step-end infinite;
}

@keyframes blink { 0%,100% { opacity: 1; } 50% { opacity: 0; } }

/* ── BARRA DE ESTADO (FOOTER) ── */
footer {
    border: 1px solid var(--verde-dim);
    border-top: 2px solid var(--verde-vivo);
    background: var(--bg-nav);
    padding: 5px 20px;
    display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px;
    font-size: 11px; color: var(--verde-dim);
}

.ok   { color: var(--verde-vivo); text-shadow: 0 0 4px #00ff4150; }
.warn { color: var(--ambar); }
.err  { color: var(--rojo); }
`;

// ─────────────────────────────────────────────────────────────
// 8. PLANTILLA HTML BASE
// ─────────────────────────────────────────────────────────────
function html(titulo, contenido, activa = '/') {
    // Datos de usuario leídos en cada request — nunca hardcodeados
    const usuario = getUsuarioSO();
    const fecha   = getFecha();
    const host    = os.hostname();

    const navLinks = [
        ['/',          '[ INICIO ]'   ],
        ['/avisos',    '[ AVISOS ]'   ],
        ['/sistema',   '[ SISTEMA ]'  ],
        ['/registros', '[ REGISTROS ]'],
    ].map(([h, l]) =>
        `<a href="${h}"${h === activa ? ' class="active"' : ''}>${l}</a>`
    ).join('\n      ');

    const ram     = getRAM();
    const cpuCls  = _cpuTotal >= 90 ? 'err' : _cpuTotal >= 70 ? 'warn' : 'ok';
    const ramCls  = ram.pct   >= 90 ? 'err' : ram.pct   >= 75 ? 'warn' : 'ok';

    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>VAULT-TEC // ${titulo}</title>
<style>${CSS}</style>
</head>
<body>
<div class="wrapper">

  <header class="vt-header">
    <span class="logo">${LOGO}</span>
    <span class="sysid">ROBCO INDUSTRIES UNIFIED OPERATING SYSTEM — NODE.JS ${process.version}</span>
    <span class="operador">OPERADOR: ${usuario.toUpperCase()} &nbsp;|&nbsp; HOST: ${host}</span>
    <span class="stamp">${fecha}<br>${getNombreSO()} / ${getArquitectura()}</span>
  </header>

  <nav>
    ${navLinks}
  </nav>

  <main>
    <pre id="terminal-output">${contenido}</pre><span class="cursor" id="cursor"></span>
  </main>

  <footer>
    <span>CPU: <span class="${cpuCls}">${barra(_cpuTotal, 12)}</span></span>
    <span>RAM: <span class="${ramCls}">${barra(ram.pct, 12)}</span></span>
    <span>MÓDULO: <span class="ok">${titulo}</span></span>
    <span>PID: <span class="ok">${process.pid}</span> &nbsp; ESTADO: <span class="ok">● OPERATIVO</span></span>
  </footer>

</div>
<script src="/terminal.js"></script>
</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────
// 9. CONTENIDOS DE CADA MÓDULO
// ─────────────────────────────────────────────────────────────

function contenidoInicio() {
    const ram = getRAM();
    const ip  = getIPLocal();
    const usr = getUsuarioSO();
    return `╔══════════════════════════════════════════════════════════════════════╗
║         SISTEMA DE GESTIÓN — TERMINAL DE ACCESO PRINCIPAL            ║
╚══════════════════════════════════════════════════════════════════════╝

  OPERADOR        : ${usr.toUpperCase()}
  NIVEL DE ACCESO : SUPERVISOR
  FECHA / HORA    : ${getFecha()}

  SISTEMA         : ${getNombreSO()}
  ARQUITECTURA    : ${getArquitectura()}
  KERNEL          : ${os.release()}
  NODE.JS         : ${process.version}
  HOST            : ${os.hostname()}
  IP LOCAL        : ${ip}

  RECURSOS EN TIEMPO REAL:
    CPU TOTAL     : ${barra(_cpuTotal, 18)}
    RAM DEL SO    : ${barra(ram.pct, 18)}  (${ram.usadaMB} / ${ram.totalMB} MB)

──────────────────────────────────────────────────────────────────────

  MÓDULOS DISPONIBLES:

    ► AVISOS    — Tablón de comunicados internos del sistema.
    ► SISTEMA   — Diagnóstico completo de hardware y proceso.
    ► REGISTROS — Historial de accesos HTTP de esta sesión.

  [TAB] para navegar · [ENTER] para acceder · [ESPACIO/ESC] para saltar animación

──────────────────────────────────────────────────────────────────────
  "CONSTRUYENDO UN MAÑANA MEJOR™" — VAULT-TEC CORPORATION
`.trim();
}

function contenidoSistema() {
    const ram   = getRAM();
    const proc  = getRAMProceso();
    const cpus  = os.cpus();
    const red   = getRed();

    const heapPct  = Math.round((proc.heapUsdMB / (proc.heapTotMB || 1)) * 100);
    const redLines = red.map(r =>
        `  ${r.nom.padEnd(20)} ${r.ip.padEnd(16)} ${r.mac}  ${r.loop ? '(loopback)' : ''}`
    ).join('\n');

    // Inactividad real: calculada a partir del mismo muestreo de os.cpus()
    // que produce _cpuTotal. Es el dato equivalente a loadavg en Windows.
    const cpuIdle = Math.max(0, 100 - _cpuTotal);

    // Fila de carga: en Unix mostramos loadavg (informativo a largo plazo);
    // en Windows siempre es 0.00/0.00/0.00 (el kernel NT no lo expone),
    // así que lo omitimos y mostramos la inactividad real en su lugar.
    const filaCarga = os.platform() === 'win32'
        ? `  INACTIVIDAD     : ${barra(cpuIdle, 20)}`
        : `  CARGA PROMEDIO  : ${os.loadavg().map(l => l.toFixed(2)).join(' / ')}  (1m / 5m / 15m)`;

    return `╔══════════════════════════════════════════════════════════════════════╗
║             DIAGNÓSTICO DEL SERVIDOR — TIEMPO REAL                   ║
╚══════════════════════════════════════════════════════════════════════╝

  FECHA / HORA    : ${getFecha()}
  HOST            : ${os.hostname()}
  SISTEMA         : ${getNombreSO()}
  ARQUITECTURA    : ${getArquitectura()}
  KERNEL          : ${os.release()}
  NODE.JS         : ${process.version}  (PID: ${process.pid})

──────────────────────────────────────────────────────────────────────
  PROCESADOR
──────────────────────────────────────────────────────────────────────

  MODELO          : ${cpus[0]?.model?.trim() ?? 'N/D'}
  NÚCLEOS LÓGICOS : ${cpus.length}
  VELOCIDAD       : ${cpus[0]?.speed ?? 'N/D'} MHz

  USO TOTAL       : ${barra(_cpuTotal, 20)}
  — USUARIO       : ${barra(_cpuUsuario, 20)}
  — SISTEMA       : ${barra(_cpuSistema, 20)}
${filaCarga}

──────────────────────────────────────────────────────────────────────
  MEMORIA RAM — SISTEMA OPERATIVO
──────────────────────────────────────────────────────────────────────

  TOTAL           : ${ram.totalMB.toLocaleString()} MB
  USADA           : ${ram.usadaMB.toLocaleString()} MB  ${barra(ram.pct)}
  LIBRE           : ${ram.libreMB.toLocaleString()} MB
  ESTADO          : ${ram.pct >= 90 ? '!!! CRÍTICO — USO MUY ELEVADO' :
                     ram.pct >= 75 ? '↑↑  ADVERTENCIA — USO ELEVADO' : '✓   NOMINAL'}

──────────────────────────────────────────────────────────────────────
  PROCESO NODE.JS
──────────────────────────────────────────────────────────────────────

  MEMORIA RSS     : ${proc.rssMB} MB  (físico total del proceso)
  HEAP TOTAL      : ${proc.heapTotMB} MB
  HEAP USADO      : ${proc.heapUsdMB} MB  ${barra(heapPct, 14)}
  EXTERNO (C++)   : ${proc.extMB} MB
  UPTIME PROCESO  : ${uptimeProceso()}
  UPTIME SISTEMA  : ${uptimeSO()}

──────────────────────────────────────────────────────────────────────
  INTERFACES DE RED (IPv4)
──────────────────────────────────────────────────────────────────────

${redLines}

──────────────────────────────────────────────────────────────────────
  SERVIDOR HTTP
──────────────────────────────────────────────────────────────────────

  ESCUCHANDO EN   : http://localhost:${PUERTO}
  ENDPOINT JSON   : http://localhost:${PUERTO}/api/stats
  LOG SESIÓN      : ${ACCESOS.length} accesos registrados

──────────────────────────────────────────────────────────────────────
  FIN DEL DIAGNÓSTICO — VAULT-TEC CORPORATION
`.trim();
}

function contenidoRegistros() {
    if (ACCESOS.length === 0) {
        return `╔══════════════════════════════════════════════════════════════════════╗
║             REGISTRO DE ACCESOS — VAULT-TEC SECURITY                 ║
╚══════════════════════════════════════════════════════════════════════╝

  SIN REGISTROS. Navegue entre módulos para generar entradas.
  Todos los accesos HTTP quedan registrados automáticamente.
`.trim();
    }

    const filas = ACCESOS.map(r =>
        `  ${r.fecha.padEnd(30)} ${String(r.cod).padEnd(5)} ${r.url.padEnd(14)} ${r.ip}`
    ).join('\n');

    return `╔══════════════════════════════════════════════════════════════════════╗
║             REGISTRO DE ACCESOS — VAULT-TEC SECURITY                 ║
╚══════════════════════════════════════════════════════════════════════╝

  FECHA / HORA                     COD   MÓDULO         IP
  ────────────────────────────────────────────────────────────────────
${filas}

  ────────────────────────────────────────────────────────────────────
  TOTAL EN SESIÓN : ${ACCESOS.length} accesos
  NOTA: el registro se reinicia al detener el servidor (memoria volátil).
  VAULT-TEC SECURITY — TODOS LOS ACCESOS SON MONITOREADOS.
`.trim();
}

function contenidoAvisos(data) {
    return `╔══════════════════════════════════════════════════════════════════════╗
║              TABLÓN DE AVISOS INTERNOS — VAULT-TEC CORP.             ║
╚══════════════════════════════════════════════════════════════════════╝

  ACTUALIZADO     : ${getFecha()}
  OPERADOR        : ${getUsuarioSO().toUpperCase()}
  ────────────────────────────────────────────────────────────────────

${data.trim()}

  ────────────────────────────────────────────────────────────────────
  FIN DE AVISOS — VAULT-TEC CORPORATION`.trim();
}

function contenidoError(codigo, detalle, ruta) {
    return `╔══════════════════════════════════════════════════════════════════════╗
║                      ⚠  ERROR DEL SISTEMA  ⚠                         ║
╚══════════════════════════════════════════════════════════════════════╝

  CÓDIGO          : ${codigo}
  RUTA            : ${ruta}
  FECHA / HORA    : ${getFecha()}

  ${detalle}

  Contacte al Departamento de Soporte Técnico del Vault.
  VAULT-TEC — TODOS LOS ERRORES QUEDAN REGISTRADOS.`.trim();
}

// ─────────────────────────────────────────────────────────────
// 10. REQUEST HANDLER
// ─────────────────────────────────────────────────────────────
const requestHandler = (req, res) => {
    const ip = req.socket?.remoteAddress ?? '---';

    if (req.url === '/') {
        registrar('/', 200, ip);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html('INICIO', contenidoInicio(), '/'));

    } else if (req.url === '/avisos') {
        fs.readFile(RUTA_AVISOS, 'utf8', (err, data) => {
            if (err) {
                registrar('/avisos', 500, ip);
                res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
                res.end(html('ERROR 500',
                    contenidoError(500,
                        `ERROR CRÍTICO: no se pudo leer '${ARCHIVO_AVISOS}'.\n  Verifique que existe y tiene permisos de lectura.`,
                        '/avisos'),
                    '/'));
                return;
            }
            registrar('/avisos', 200, ip);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(html('AVISOS', contenidoAvisos(data), '/avisos'));
        });

    } else if (req.url === '/sistema') {
        registrar('/sistema', 200, ip);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html('SISTEMA', contenidoSistema(), '/sistema'));

    } else if (req.url === '/registros') {
        registrar('/registros', 200, ip);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html('REGISTROS', contenidoRegistros(), '/registros'));

    } else if (req.url === '/terminal.js') {
        fs.readFile(path.join(__dirname, 'terminal.js'), (err, data) => {
            if (err) { res.writeHead(404); res.end('JS no encontrado'); return; }
            res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
            res.end(data);
        });

    } else if (req.url === '/api/stats') {
        // Endpoint JSON — todos los datos del sistema en tiempo real
        const ram  = getRAM();
        const proc = getRAMProceso();
        registrar('/api/stats', 200, ip);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
            fecha:    getFecha(),
            sistema:  { so: getNombreSO(), arch: getArquitectura(), kernel: os.release(), host: os.hostname() },
            cpu:      { total: _cpuTotal, usuario: _cpuUsuario, sistema: _cpuSistema, nucleos: os.cpus().length },
            ram:      ram,
            proceso:  { ...proc, uptime: uptimeProceso(), pid: process.pid, version: process.version },
            so:       { uptime: uptimeSO() },
            red:      getRed(),
        }, null, 2));

    } else {
        registrar(req.url, 404, ip);
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html('ERROR 404',
            contenidoError(404,
                `La ruta '${req.url}' no existe en este terminal.\n  Use los enlaces de navegación para acceder a los módulos disponibles.`,
                req.url),
            '/'));
    }
};

// ─────────────────────────────────────────────────────────────
// 11. INICIAR SERVIDOR
// ─────────────────────────────────────────────────────────────
const server = http.createServer(requestHandler);

server.listen(PUERTO, () => {
    const W   = 52;
    const SEP = '─'.repeat(W);
    const row = (txt) => `  ║  ${txt.padEnd(W - 2)}║`;

    console.log('');
    console.log(`  ╔${SEP}╗`);
    console.log(row('VAULT-TEC TERMINAL — SERVIDOR OPERATIVO'));
    console.log(`  ╠${SEP}╣`);
    console.log(row(`URL       : http://localhost:${PUERTO}`));
    console.log(row(`SISTEMA   : ${getNombreSO()} / ${getArquitectura()}`));
    console.log(row(`KERNEL    : ${os.release()}`));
    console.log(row(`HOST      : ${os.hostname()}`));
    console.log(row(`OPERADOR  : ${getUsuarioSO()}`));
    console.log(row(`NODE.JS   : ${process.version}`));
    console.log(row(`PID       : ${process.pid}`));
    console.log(row(`IP LOCAL  : ${getIPLocal()}`));
    console.log(`  ╠${SEP}╣`);
    console.log(row('API JSON  : /api/stats'));
    console.log(row('CPU       : muestreo real via os.cpus() — 1s'));
    console.log(`  ╚${SEP}╝`);
    console.log('');
});
