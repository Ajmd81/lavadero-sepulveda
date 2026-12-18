/**
 * Gestión del consentimiento de cookies — Lavadero Sepúlveda
 *
 * Categorías:
 *   - necesarias  → siempre activas (no requieren consentimiento)
 *   - externos    → Google Maps (iframes con data-consent-src="...")
 *   - analiticas  → Google Analytics (solo si GA_ID está configurado)
 *
 * El consentimiento se guarda en la cookie "lavadero_consent" con fecha y versión.
 * Si cambias las cookies que usa la web, sube CONSENT_VERSION y se volverá a preguntar.
 */
(function () {
    'use strict';

    // Pon aquí tu ID de GA4 (p. ej. 'G-XXXXXXXXXX') solo si usas Google Analytics.
    // Si se queda vacío, la categoría "Analíticas" no aparece y no se carga nada.
    // OJO: si lo activas, añade https://www.googletagmanager.com a script-src y
    // https://*.google-analytics.com a connect-src en la CSP de SecurityConfig.
    const GA_ID = '';

    const CONSENT_COOKIE = 'lavadero_consent';
    const CONSENT_VERSION = 1;
    const CONSENT_DAYS = 180; // la AEPD recomienda renovar el consentimiento como máximo cada 24 meses

    // ── Cookie helpers ──────────────────────────────────────────────────────
    function setCookie(name, value, days) {
        const expires = new Date(Date.now() + days * 864e5).toUTCString();
        const secure = location.protocol === 'https:' ? ';Secure' : '';
        document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires};path=/;SameSite=Lax${secure}`;
    }

    function getCookie(name) {
        const match = document.cookie.split('; ').find(c => c.startsWith(name + '='));
        return match ? decodeURIComponent(match.substring(name.length + 1)) : null;
    }

    function deleteCookie(name) {
        const domain = location.hostname.replace(/^www\./, '');
        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=.${domain}`;
    }

    // ── Estado del consentimiento ───────────────────────────────────────────
    function readConsent() {
        try {
            const raw = getCookie(CONSENT_COOKIE);
            if (!raw) return null;
            const c = JSON.parse(raw);
            return c.v === CONSENT_VERSION ? c : null;
        } catch (e) {
            return null;
        }
    }

    function saveConsent(externos, analiticas) {
        const consent = {
            v: CONSENT_VERSION,
            externos: !!externos,
            analiticas: !!(analiticas && GA_ID),
            fecha: new Date().toISOString()
        };
        setCookie(CONSENT_COOKIE, JSON.stringify(consent), CONSENT_DAYS);

        // Limpieza de cookies antiguas del banner anterior
        ['cookieConsent', 'cookiePreferences', 'cookieTimestamp'].forEach(deleteCookie);

        if (!consent.analiticas) {
            document.cookie.split('; ').forEach(c => {
                const n = c.split('=')[0];
                if (n.startsWith('_ga') || n === '_gid') deleteCookie(n);
            });
        }
        applyConsent(consent);
        return consent;
    }

    // ── Aplicar consentimiento ──────────────────────────────────────────────
    function applyConsent(consent) {
        if (consent && consent.externos) loadExternalEmbeds();
        if (consent && consent.analiticas) loadGoogleAnalytics();
    }

    function loadExternalEmbeds() {
        document.querySelectorAll('iframe[data-consent-src]').forEach(iframe => {
            if (!iframe.getAttribute('src')) iframe.setAttribute('src', iframe.dataset.consentSrc);
            iframe.hidden = false;
            const placeholder = iframe.parentElement.querySelector('.consent-placeholder');
            if (placeholder) placeholder.hidden = true;
        });
    }

    let gaLoaded = false;
    function loadGoogleAnalytics() {
        if (!GA_ID || gaLoaded) return;
        gaLoaded = true;
        const s = document.createElement('script');
        s.async = true;
        s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
        document.head.appendChild(s);
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        window.gtag('js', new Date());
        window.gtag('config', GA_ID, { anonymize_ip: true, cookie_flags: 'SameSite=Lax;Secure' });
    }

    // ── UI del banner ───────────────────────────────────────────────────────
    let banner, config, btnConfigure, btnSave, chkExternos, chkAnaliticas;

    function showBanner(openConfig) {
        if (!banner) return;
        const current = readConsent();
        if (chkExternos) chkExternos.checked = current ? current.externos : false;
        if (chkAnaliticas) chkAnaliticas.checked = current ? current.analiticas : false;
        toggleConfig(!!openConfig);
        banner.hidden = false;
        requestAnimationFrame(() => banner.classList.add('show'));
    }

    function hideBanner() {
        if (!banner) return;
        banner.classList.remove('show');
        setTimeout(() => { banner.hidden = true; }, 400);
    }

    function toggleConfig(open) {
        if (config) config.hidden = !open;
        if (btnConfigure) btnConfigure.hidden = open;
        if (btnSave) btnSave.hidden = !open;
    }

    function init() {
        banner = document.getElementById('cookieBanner');
        config = document.getElementById('cookieConfig');
        btnConfigure = document.getElementById('cookieConfigure');
        btnSave = document.getElementById('cookieSave');
        chkExternos = document.getElementById('cookieExternos');
        chkAnaliticas = document.getElementById('cookieAnaliticas');

        // Mostrar la categoría de analíticas solo si se usa Google Analytics
        if (GA_ID) document.querySelectorAll('.js-only-analytics').forEach(el => { el.hidden = false; });

        if (banner) {
            document.getElementById('cookieAccept').addEventListener('click', () => { saveConsent(true, true); hideBanner(); });
            document.getElementById('cookieReject').addEventListener('click', () => { saveConsent(false, false); hideBanner(); });
            btnConfigure.addEventListener('click', () => toggleConfig(true));
            btnSave.addEventListener('click', () => {
                saveConsent(chkExternos.checked, chkAnaliticas && chkAnaliticas.checked);
                hideBanner();
            });
        }

        // Enlaces "Configurar cookies" (pie de página y política de cookies)
        document.querySelectorAll('[data-cookie-settings]').forEach(el =>
            el.addEventListener('click', e => { e.preventDefault(); showBanner(true); }));

        // Botones "Cargar mapa" de los contenidos bloqueados
        document.querySelectorAll('[data-consent-accept-externos]').forEach(el =>
            el.addEventListener('click', () => {
                const current = readConsent();
                saveConsent(true, current ? current.analiticas : false);
                hideBanner();
            }));

        const consent = readConsent();
        if (consent) applyConsent(consent);
        else showBanner(false);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    // Acceso desde consola para pruebas: cookieBanner.reset()
    window.cookieBanner = {
        open: () => showBanner(true),
        getConsent: readConsent,
        reset: () => { deleteCookie(CONSENT_COOKIE); location.reload(); }
    };
})();
