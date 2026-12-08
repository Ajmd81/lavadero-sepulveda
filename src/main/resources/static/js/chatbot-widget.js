// ============================================================================
// CHAT DE LAVADERO SEPÚLVEDA
// - Modo agente IA: conversación libre (el backend usa Claude + herramientas)
// - Modo clásico: menú de botones (si el backend no tiene IA configurada)
// ============================================================================

const CHATBOT_CONFIG = {
    apiUrl: '/api/chatbot/message',
    modoUrl: '/api/chatbot/modo',
    typingDelay: 400,
    storageKey: 'chatbotHistorial',
    sessionKey: 'chatbotSessionId'
};

const SUGERENCIAS_IA = [
    '📅 Quiero reservar una cita',
    '💶 ¿Cuánto cuesta un lavado completo?',
    '🕒 ¿Qué horario tenéis?',
    '📍 ¿Dónde estáis?'
];

// ============================================================================
// ESTADO
// ============================================================================

let modoIa = null;          // null = aún no consultado
let enviando = false;
let waitingForUserName = false;

function getSessionId() {
    let id = sessionStorage.getItem(CHATBOT_CONFIG.sessionKey);
    if (!id) {
        id = 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12);
        sessionStorage.setItem(CHATBOT_CONFIG.sessionKey, id);
    }
    return id;
}

function getUserName() { return localStorage.getItem('chatbotUserName'); }
function setUserName(name) { localStorage.setItem('chatbotUserName', name); }

async function detectarModo() {
    if (modoIa !== null) return modoIa;
    try {
        const r = await fetch(CHATBOT_CONFIG.modoUrl);
        const data = await r.json();
        modoIa = !!data.agenteIa;
    } catch {
        modoIa = false;
    }
    return modoIa;
}

// ============================================================================
// HISTORIAL EN sessionStorage (para no perder la charla al cambiar de página)
// ============================================================================

function guardarEnHistorial(tipo, texto) {
    try {
        const h = JSON.parse(sessionStorage.getItem(CHATBOT_CONFIG.storageKey) || '[]');
        h.push({ tipo, texto, hora: getCurrentTime() });
        sessionStorage.setItem(CHATBOT_CONFIG.storageKey, JSON.stringify(h.slice(-60)));
    } catch { /* almacenamiento no disponible: no pasa nada */ }
}

function restaurarHistorial() {
    try {
        const h = JSON.parse(sessionStorage.getItem(CHATBOT_CONFIG.storageKey) || '[]');
        h.forEach(m => pintarMensaje(m.tipo, m.texto, m.hora));
        return h.length > 0;
    } catch {
        return false;
    }
}

// ============================================================================
// SONIDO
// ============================================================================

function playSound(id) {
    const sound = document.getElementById(id);
    if (!sound) return;
    sound.volume = 0.3;
    sound.currentTime = 0;
    sound.play().catch(() => {});
}

// ============================================================================
// ENVÍO
// ============================================================================

async function sendMessage() {
    const input = document.getElementById('user-input');
    const message = input.value.trim();
    if (!message || enviando) return;
    input.value = '';
    await enviarTexto(message);
}

async function enviarTexto(message) {
    addUserMessage(message);
    hideQuickOptions();

    // Modo clásico: primero se pide el nombre
    if (!modoIa && waitingForUserName) {
        setUserName(message);
        waitingForUserName = false;
        addBotMessage({ message: `😊 ¡Encantado de conocerte, **${message}**!\n¿En qué puedo ayudarte hoy?` });
        await sendIntent('MENU', null);
        return;
    }

    await sendIntent(null, message);
}

function sendQuickOption(intent) {
    if (enviando) return;
    hideQuickOptions();
    sendIntent(intent, null);
}

async function sendIntent(intent, message) {
    setEnviando(true);
    showTypingIndicator();
    try {
        const response = await fetch(CHATBOT_CONFIG.apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ intent, message, sessionId: getSessionId() })
        });

        if (response.status === 429) {
            const data = await response.json().catch(() => ({}));
            const seg = data.retryAfter || 60;
            hideTypingIndicator();
            addBotMessage({
                message: `⏳ Has enviado muchos mensajes seguidos. Espera ${Math.ceil(seg / 60)} minuto(s), o llámanos al 658 527 186.`
            });
            return;
        }

        const data = await response.json();
        if (!modoIa) await esperar(CHATBOT_CONFIG.typingDelay);
        hideTypingIndicator();
        addBotMessage(data.message || data.options || data.formUrl || data.redirectUrl
            ? data
            : { message: data.error || '😔 Ha ocurrido un error. Inténtalo de nuevo.' });

    } catch {
        hideTypingIndicator();
        addBotMessage({ message: '😔 Ha ocurrido un error de conexión. Inténtalo de nuevo.' });
    } finally {
        setEnviando(false);
    }
}

function setEnviando(valor) {
    enviando = valor;
    const input = document.getElementById('user-input');
    const btn = document.querySelector('#chatbot-input .send-btn');
    if (input) input.disabled = valor;
    if (btn) btn.disabled = valor;
    if (!valor && input) input.focus();
}

// ============================================================================
// UI MENSAJES
// ============================================================================

function pintarMensaje(tipo, texto, hora) {
    const messages = document.getElementById('chatbot-messages');
    const contenido = tipo === 'user' ? escapeHtml(texto) : formatMessage(texto);
    messages.insertAdjacentHTML('beforeend', `
        <div class="message ${tipo === 'user' ? 'user-message' : 'bot-message'}">
            <div class="message-content">${contenido}</div>
            <span class="message-time">${hora || getCurrentTime()}</span>
        </div>
    `);
    scrollToBottom();
}

function addUserMessage(message) {
    pintarMensaje('user', message);
    guardarEnHistorial('user', message);
}

function addBotMessage(data) {
    if (data.message) {
        playSound('chat-message-sound');
        pintarMensaje('bot', data.message);
        guardarEnHistorial('bot', data.message);
    }

    // Modo clásico: navegación a formulario / página
    if (data.formUrl || data.redirectUrl) {
        sessionStorage.setItem('reopenChatbot', 'true');
        setTimeout(() => { window.location.href = data.formUrl || data.redirectUrl; }, 800);
        return;
    }

    if (data.options) addQuickOptions(data.options.map(o => ({ label: o.label, intent: o.value })));
    scrollToBottom();
}

// ============================================================================
// BOTONES RÁPIDOS
// - { label, intent } → modo clásico (envía intención)
// - { label, texto }  → modo IA (envía el texto como si lo escribiera el cliente)
// ============================================================================

function addQuickOptions(options) {
    const messages = document.getElementById('chatbot-messages');
    const cont = document.createElement('div');
    cont.className = 'quick-options';
    options.forEach(o => {
        const b = document.createElement('button');
        b.className = 'option-btn';
        b.type = 'button';
        b.textContent = o.label;
        b.addEventListener('click', () => {
            if (o.intent) sendQuickOption(o.intent);
            else if (!enviando) enviarTexto(o.texto);
        });
        cont.appendChild(b);
    });
    messages.appendChild(cont);
    scrollToBottom();
}

function hideQuickOptions() {
    document.querySelectorAll('.quick-options').forEach(el => el.remove());
}

// ============================================================================
// TYPING
// ============================================================================

function showTypingIndicator() {
    hideTypingIndicator();
    const messages = document.getElementById('chatbot-messages');
    messages.insertAdjacentHTML('beforeend', `
        <div class="message bot-message typing-message">
            <div class="typing-indicator"><span></span><span></span><span></span></div>
        </div>
    `);
    scrollToBottom();
}

function hideTypingIndicator() {
    document.querySelectorAll('.typing-message').forEach(el => el.remove());
}

// ============================================================================
// ABRIR / CERRAR
// ============================================================================

async function toggleChat() {
    const chatWindow = document.getElementById('chatbot-window');
    if (!chatWindow) return;

    if (chatWindow.classList.contains('active')) {
        chatWindow.classList.remove('active');
        setTimeout(() => chatWindow.style.display = 'none', 300);
        return;
    }

    abrirVentana(chatWindow);
    playSound('chat-open-sound');

    const messages = document.getElementById('chatbot-messages');
    if (messages.children.length === 0) {
        await iniciarConversacion();
    }
    setTimeout(() => document.getElementById('user-input')?.focus(), 200);
}

function abrirVentana(chatWindow) {
    chatWindow.style.display = 'flex';
    setTimeout(() => chatWindow.classList.add('active'), 10);
}

async function iniciarConversacion() {
    await detectarModo();

    if (restaurarHistorial()) {
        if (modoIa) addQuickOptions(SUGERENCIAS_IA.map(t => ({ label: t, texto: t })));
        else await sendIntent('MENU', null);
        return;
    }

    if (modoIa) {
        addBotMessage({
            message: '👋 **¡Hola! Soy el asistente de Lavadero Sepúlveda.**\n'
                + 'Puedo decirte precios y horarios, buscarte un hueco y dejarte la cita reservada. ¿En qué te ayudo?'
        });
        addQuickOptions(SUGERENCIAS_IA.map(t => ({ label: t, texto: t })));
        return;
    }

    // Modo clásico
    if (!getUserName()) {
        addBotMessage({ message: '👋 **¡Hola! Bienvenido/a a Lavadero Sepúlveda**\nAntes de empezar, **¿cómo te llamas?**' });
        waitingForUserName = true;
    } else {
        await sendIntent('MENU', null);
    }
}

// Reabrir el chat al volver de una página a la que nos llevó el modo clásico
document.addEventListener('DOMContentLoaded', async () => {
    if (sessionStorage.getItem('reopenChatbot') === 'true') {
        sessionStorage.removeItem('reopenChatbot');
        const chatWindow = document.getElementById('chatbot-window');
        if (!chatWindow) return;
        abrirVentana(chatWindow);
        await iniciarConversacion();
    }
});

// ============================================================================
// UTILS
// ============================================================================

function scrollToBottom() {
    const messages = document.getElementById('chatbot-messages');
    if (messages) messages.scrollTop = messages.scrollHeight;
}

/**
 * Convierte el texto del bot a HTML SEGURO:
 * primero se escapa todo (la respuesta viene de una IA), y después se aplican
 * solo **negrita**, saltos de línea y enlaces a páginas propias / tel / WhatsApp.
 */
function formatMessage(t) {
    let html = escapeHtml(t);
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(^|\s)(\/(?:nueva-cita|tarifas|horario|galeria|productos))(?=[\s.,;:!?)]|$)/g,
        '$1<a href="$2">$2</a>');
    html = html.replace(/\b658\s?527\s?186\b/g, '<a href="tel:+34658527186">$&</a>');
    html = html.replace(/\n/g, '<br>');
    return html;
}

function escapeHtml(t) {
    const d = document.createElement('div');
    d.textContent = t;
    return d.innerHTML;
}

function getCurrentTime() {
    const d = new Date();
    return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
}

function esperar(ms) { return new Promise(r => setTimeout(r, ms)); }

function handleKeyPress(event) {
    if (event.key === 'Enter') sendMessage();
}

// ============================================================================
// EXPORTS (usados desde el HTML)
// ============================================================================

window.sendMessage = sendMessage;
window.sendQuickOption = sendQuickOption;
window.toggleChat = toggleChat;
window.handleKeyPress = handleKeyPress;
