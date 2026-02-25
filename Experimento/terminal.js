/**
 * VAULT-TEC TERMINAL — terminal.js
 * ─────────────────────────────────────────────────────────────────────
 * Motor cliente: audio CRT auténtico estilo Fallout, efecto typewriter
 * y navegación completa por teclado.
 *
 * AUDIO — Arquitectura del beep Fallout:
 *   Los terminales de Fallout 3 / New Vegas producen un pulso de onda
 *   cuadrada (~820 Hz, ~13 ms) filtrado por un low-pass que simula el
 *   altavoz de fósforo CRT, mezclado con una ráfaga de ruido blanco de
 *   3 ms que forma el transiente físico del "click" de tecla.
 *   Se reproduce mediante Web Audio API (sin dependencias externas).
 */

// ─────────────────────────────────────────────────────────────
// CONFIGURACIÓN
// ─────────────────────────────────────────────────────────────
const CFG = {
    // ── Typewriter ──
    SPEED_CHAR:   16,   // ms/carácter normal
    SPEED_SPACE:  22,   // ms en espacio / salto de línea
    SPEED_PUNCT: 110,   // ms tras puntuación ( . , ! ? : — )
    SPEED_BOX:     8,   // ms en caracteres de caja ASCII (más rápido)

    // ── Audio ──
    VOL:       0.10,    // Volumen maestro 0–1
    AUDIO_ON:  true,

    // Beep principal: onda cuadrada + LPF
    KEY_FREQ:  820,     // Hz — frecuencia de la onda cuadrada
    KEY_DUR:   0.013,   // s  — duración total del pulso
    KEY_LPF:   1650,    // Hz — corte del low-pass filter (carácter CRT)
    KEY_NOISE: 0.003,   // s  — duración del ruido de ataque

    // Retorno de carro / salto de línea
    ENTER_FREQ: 210,
    ENTER_DUR:  0.07,

    // Navegación: doble tono hi→lo al enfocar un enlace
    NAV_HI:  640,
    NAV_LO:  430,
    NAV_DUR: 0.038,

    // Confirmación (ENTER en enlace): secuencia de 3 tonos
    CONFIRM_SEQ: [300, 480, 300],
    CONFIRM_GAP: 80,
    CONFIRM_DUR: 0.07,

    // Boot al cargar la página: dos tonos ascendentes
    BOOT_SEQ: [260, 420],
    BOOT_GAP: 130,
    BOOT_DUR: 0.09,

    // Error 404/500: tres tonos descendentes en sawtooth
    ERR_SEQ: [320, 220, 140],
    ERR_GAP: 160,
    ERR_DUR: 0.14,

    SKIP_ON_CLICK: true,   // Click en el panel salta la animación
};

// ─────────────────────────────────────────────────────────────
// MOTOR DE AUDIO
// ─────────────────────────────────────────────────────────────
let _ctx = null;

/** Obtiene (o crea y reanuda) el AudioContext. */
function audioCtx() {
    if (!_ctx) _ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (_ctx.state === 'suspended') _ctx.resume();
    return _ctx;
}

/**
 * Genera el beep auténtico de terminal Fallout.
 *
 * Dos capas sumadas:
 *
 *  CAPA 1 — Oscilador cuadrado → BiquadFilter (lowpass) → GainNode
 *    La onda cuadrada genera armónicos impares que dan el carácter
 *    electrónico. El LPF a 1650 Hz corta los armónicos altos igual
 *    que los altavoces de fósforo CRT de baja potencia.
 *    Envolvente: ataque instantáneo + decay exponencial muy rápido.
 *
 *  CAPA 2 — BufferSource (ruido blanco) → BiquadFilter (bandpass) → Gain
 *    3 ms de ruido blanco con decay cúbico integrado en los samples.
 *    Pasa por un bandpass centrado en la misma frecuencia del tono.
 *    Solo se percibe como el "clic" del transiente de ataque.
 *
 * @param {number} freq  Frecuencia en Hz (default: CFG.KEY_FREQ)
 * @param {number} dur   Duración en segundos (default: CFG.KEY_DUR)
 * @param {number} vol   Volumen 0–1 (default: CFG.VOL)
 */
function falloutBeep(freq, dur, vol) {
    freq = freq ?? CFG.KEY_FREQ;
    dur  = dur  ?? CFG.KEY_DUR;
    vol  = vol  ?? CFG.VOL;
    if (!CFG.AUDIO_ON) return;
    try {
        const ctx = audioCtx();
        const t   = ctx.currentTime;

        // ── Capa 1: oscilador cuadrado ─────────────────────────────
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, t);

        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(CFG.KEY_LPF, t);
        lpf.Q.setValueAtTime(0.35, t);   // Q bajo = pendiente suave, no resonante

        const gOsc = ctx.createGain();
        gOsc.gain.setValueAtTime(vol, t);
        gOsc.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        osc.connect(lpf);
        lpf.connect(gOsc);
        gOsc.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.004);

        // ── Capa 2: ruido blanco de ataque (transiente) ────────────
        const ns  = Math.ceil(ctx.sampleRate * CFG.KEY_NOISE);
        const buf = ctx.createBuffer(1, ns, ctx.sampleRate);
        const dat = buf.getChannelData(0);
        for (let i = 0; i < ns; i++) {
            // Decay cúbico integrado en los propios samples
            dat[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ns, 3);
        }

        const nSrc = ctx.createBufferSource();
        nSrc.buffer = buf;

        const bpf = ctx.createBiquadFilter();
        bpf.type = 'bandpass';
        bpf.frequency.setValueAtTime(freq * 1.1, t);
        bpf.Q.setValueAtTime(1.2, t);

        const gNoise = ctx.createGain();
        gNoise.gain.setValueAtTime(vol * 0.55, t);

        nSrc.connect(bpf);
        bpf.connect(gNoise);
        gNoise.connect(ctx.destination);
        nSrc.start(t);

    } catch (_) { /* AudioContext no disponible en este entorno */ }
}

/**
 * Toca una secuencia de tonos falloutBeep separados por gapMs.
 * @param {number[]} freqs
 * @param {number}   gapMs
 * @param {number}   dur
 * @param {number}   [vol]
 */
function seq(freqs, gapMs, dur, vol) {
    freqs.forEach((f, i) =>
        setTimeout(() => falloutBeep(f, dur, vol ?? CFG.VOL * 1.4), i * gapMs)
    );
}

// ── Sonidos nombrados ────────────────────────────────────────
const SFX = {
    // Carácter de texto normal
    char:  () => falloutBeep(CFG.KEY_FREQ, CFG.KEY_DUR, CFG.VOL),

    // Caracteres de caja ASCII (╔ ═ ║ …): más grave y breve
    box:   () => falloutBeep(CFG.KEY_FREQ * 0.74, CFG.KEY_DUR * 0.85, CFG.VOL * 0.82),

    // Salto de línea: tono grave más largo
    enter: () => falloutBeep(CFG.ENTER_FREQ, CFG.ENTER_DUR, CFG.VOL * 1.3),

    // Foco en enlace de navegación: doble tono hi→lo
    navFocus: () => {
        falloutBeep(CFG.NAV_HI, CFG.NAV_DUR, CFG.VOL * 1.1);
        setTimeout(() => falloutBeep(CFG.NAV_LO, CFG.NAV_DUR * 0.75, CFG.VOL * 0.9), 55);
    },

    // ENTER sobre enlace: secuencia de confirmación de 3 tonos
    confirm: () => seq(CFG.CONFIRM_SEQ, CFG.CONFIRM_GAP, CFG.CONFIRM_DUR),

    // Boot de página: dos tonos ascendentes (encendido de terminal)
    boot: () => seq(CFG.BOOT_SEQ, CFG.BOOT_GAP, CFG.BOOT_DUR, CFG.VOL * 1.6),

    // Error 404/500: tres tonos descendentes en sawtooth
    error: () => {
        CFG.ERR_SEQ.forEach((f, i) => {
            setTimeout(() => {
                if (!CFG.AUDIO_ON) return;
                try {
                    const ctx = audioCtx();
                    const t   = ctx.currentTime;
                    const osc = ctx.createOscillator();
                    const g   = ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(f, t);
                    g.gain.setValueAtTime(CFG.VOL * 2.0, t);
                    g.gain.exponentialRampToValueAtTime(0.0001, t + CFG.ERR_DUR);
                    osc.connect(g);
                    g.connect(ctx.destination);
                    osc.start(t);
                    osc.stop(t + CFG.ERR_DUR + 0.01);
                } catch (_) {}
            }, i * CFG.ERR_GAP);
        });
    },
};

// ─────────────────────────────────────────────────────────────
// TYPEWRITER
// ─────────────────────────────────────────────────────────────

// Caracteres de caja/marco ASCII para sonido diferenciado
const BOX_SET  = new Set([
    '╔','╗','╚','╝','╠','╣','╦','╩','╬','═','║',
    '─','┼','├','┤','┬','┴','│','┌','┐','└','┘',
]);
const PUNCT_RE = /[.,!?:;—]/;

let animating = false;
let skipNow   = false;

/**
 * Anima el texto `text` en el elemento `el`, carácter a carácter.
 * Produce el sonido apropiado por tipo de carácter.
 * Llama a `onDone` al terminar o al saltar.
 *
 * @param {HTMLElement} el
 * @param {string}      text
 * @param {Function}    [onDone]
 */
function typeWriter(el, text, onDone) {
    let i  = 0;
    animating = true;
    skipNow   = false;
    el.textContent = '';

    const cursor = document.getElementById('cursor');
    if (cursor) cursor.style.display = 'inline-block';

    setTimeout(() => SFX.boot(), 80);

    (function tick() {
        if (skipNow) {
            el.textContent = text;
            animating = false;
            if (onDone) onDone();
            return;
        }
        if (i >= text.length) {
            animating = false;
            if (onDone) onDone();
            return;
        }

        const ch = text[i++];
        el.textContent += ch;

        // Scroll automático hacia el final del panel
        const panel = el.closest('main') || el.parentElement;
        if (panel) panel.scrollTop = panel.scrollHeight;

        // ── Sonido por tipo de carácter ─────────────────────────────
        if      (ch === '\n')       SFX.enter();
        else if (BOX_SET.has(ch))   SFX.box();
        else if (ch.trim() !== '')  SFX.char();

        // ── Delay variable por tipo de carácter ─────────────────────
        let delay = CFG.SPEED_CHAR;
        if      (ch === '\n')           delay = CFG.SPEED_SPACE;
        else if (ch === ' ')            delay = CFG.SPEED_SPACE * 0.6;
        else if (PUNCT_RE.test(ch))     delay = CFG.SPEED_PUNCT;
        else if (BOX_SET.has(ch))       delay = CFG.SPEED_BOX;

        setTimeout(tick, delay);
    })();
}

// ─────────────────────────────────────────────────────────────
// NAVEGACIÓN POR TECLADO
// ─────────────────────────────────────────────────────────────
let navReady = false;

function initNav() {
    if (navReady) return;
    navReady = true;

    const links = Array.from(document.querySelectorAll('nav a'));
    if (!links.length) return;

    // Feedback sonoro en foco y en hover de ratón
    links.forEach(a => {
        a.addEventListener('focus',      () => SFX.navFocus());
        a.addEventListener('mouseenter', () => { SFX.navFocus(); a.focus(); });
    });

    // Enfocar el enlace activo (o el primero) al cargar
    const active = document.querySelector('nav a.active') || links[0];
    setTimeout(() => active.focus(), 100);

    document.addEventListener('keydown', e => {
        const onLink = document.activeElement.tagName === 'A';

        // ── SKIP de animación: se evalúa PRIMERO, antes de cualquier
        // lógica de navegación. initNav() enfoca un enlace al cargar,
        // por lo que onLink=true desde el principio; si el skip se
        // condicionara a !onLink nunca llegaría a dispararse.
        // ESC salta siempre; ESPACIO salta solo si animating=true para
        // no robar el scroll de página cuando no hay animación activa.
        if (animating && (e.key === 'Escape' || e.key === ' ')) {
            e.preventDefault();
            skipNow = true;
            return;
        }

        // Bloquear navegación nativa por flechas y espacio en enlaces
        // (solo cuando NO hay animación corriendo)
        if (onLink && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key)) {
            e.preventDefault();
        }

        // ENTER sobre enlace: confirmar con sonido + navegar
        if (e.key === 'Enter' && onLink) {
            e.preventDefault();
            SFX.confirm();
            const href   = document.activeElement.href;
            const espera = CFG.CONFIRM_GAP * CFG.CONFIRM_SEQ.length + 40;
            setTimeout(() => { window.location.href = href; }, espera);
        }
    });
}

// ─────────────────────────────────────────────────────────────
// INICIALIZACIÓN
// ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    const out = document.getElementById('terminal-output');
    if (!out) return;

    // Extraer texto original y limpiar el elemento para animarlo
    const fullText = out.textContent;
    out.textContent = '';

    // Sonido de error si la página es un 404/500
    if ((fullText.includes('ERROR') && fullText.includes('CRÍTICO')) ||
         fullText.includes('RUTA NO ENCONTRADA')) {
        setTimeout(() => SFX.error(), 260);
    }

    // Click en el panel para saltar la animación
    if (CFG.SKIP_ON_CLICK) {
        out.addEventListener('click', () => { if (animating) skipNow = true; });
        out.style.cursor = 'pointer';
        out.title = 'Click o ESPACIO para saltar la animación';
    }

    initNav();
    typeWriter(out, fullText);
});