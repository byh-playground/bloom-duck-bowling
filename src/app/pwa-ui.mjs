import { ROUTES } from '../domain/arena.mjs';
import { t } from './locale.mjs';

const OFFLINE_TIP = {
    ko: '설치 후 인터넷에 연결된 상태로 한 번 더 열면 오프라인에서도 플레이할 수 있어요.',
    en: 'After installing, open the game once more online to enable offline play.',
};

export function installPwaUI({ embedded = false } = {}) {
    const panel = document.getElementById('pwa-panel');
    const button = document.getElementById('pwa-install');
    const status = document.getElementById('pwa-status');
    const offline = document.getElementById('pwa-offline');
    const standalone = matchMedia('(display-mode: standalone)');
    const ios =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(navigator.userAgent);
    const controller = navigator.serviceWorker;
    let installed = false;
    let installing = false;
    let registrationFailed = false;
    let registering = false;
    let disposed = false;
    let pwa = null;

    function render() {
        const runningAsApp = installed || standalone.matches || navigator.standalone === true;
        const connected = navigator.onLine !== false;
        // The button is also the entry point for manual installation help.
        button.hidden = runningAsApp;
        button.disabled = installing;
        status.hidden = !status.textContent;
        offline.hidden = connected;
        panel.hidden = button.hidden && status.hidden && offline.hidden;
    }

    function prepareMapArt() {
        if (embedded || !controller?.controller || navigator.onLine === false) return;
        // Map cards are lazy images. Read them through the shared runtime-cache policy
        // during a controlled visit, so an offline run does not lose the selection art.
        for (const route of ROUTES)
            void fetch(route.card.src, { cache: 'no-cache' }).catch(() => {});
    }

    // The offline banner must still work if the optional install runtime was not cached.
    // An existing worker already serves the offline page; no registration request is needed.
    async function registerWhenOnline() {
        if (embedded || disposed || registering || pwa || navigator.onLine === false) return;
        registering = true;
        registrationFailed = false;
        try {
            const { registerPwa } = await import('@bloom-gamekit/pwa');
            if (disposed) return;
            pwa = registerPwa({
                serviceWorker: './sw.js',
                onInstallable: render,
                onError(error) {
                    registrationFailed = true;
                    console.warn('Duck Bowling PWA registration failed', error);
                },
            });
        } catch (error) {
            registrationFailed = true;
            console.warn('Duck Bowling PWA runtime unavailable', error);
        } finally {
            registering = false;
            if (!disposed) render();
        }
    }

    function showInstallHelp() {
        if (navigator.onLine === false) {
            status.textContent = t({
                ko: '인터넷에 연결한 뒤 앱 설치를 다시 눌러 주세요.',
                en: 'Connect to the internet, then try installing again.',
            });
        } else if (ios) {
            status.textContent = t({
                ko: 'Safari에서 열고 공유 메뉴 → 홈 화면에 추가를 선택하세요. 웹 앱으로 열기 옵션이 있으면 켜 주세요.',
                en: 'Open in Safari, then Share → Add to Home Screen. Enable Open as Web App if available.',
            });
        } else if (android) {
            status.textContent = t({
                ko: 'Chrome에서 열고 우측 상단 ⋮ → 홈 화면에 추가 또는 앱 설치를 선택하세요.',
                en: 'Open in Chrome, then ⋮ → Add to Home screen or Install app.',
            });
        } else {
            status.textContent = t({
                ko: 'Chrome에서 열고 주소창의 설치 아이콘 또는 ⋮ → 전송, 저장, 공유 → 페이지를 앱으로 설치를 선택하세요.',
                en: 'Open in Chrome and use the address-bar install icon or ⋮ → Cast, save, and share → Install page as app.',
            });
        }
        render();
    }

    async function onInstall() {
        if (installing || installed || standalone.matches || navigator.standalone === true) return;
        if (embedded || navigator.onLine === false || !pwa?.installable) {
            showInstallHelp();
            return;
        }
        status.textContent = '';
        installing = true;
        render();
        try {
            const outcome = await pwa.install();
            if (outcome === 'accepted') {
                installed = true;
                status.textContent = registrationFailed ? '' : t(OFFLINE_TIP);
            }
        } catch (error) {
            console.warn('Duck Bowling installation failed', error);
            showInstallHelp();
        } finally {
            installing = false;
            render();
        }
    }
    function onInstalled() {
        installed = true;
        status.textContent = registrationFailed ? '' : t(OFFLINE_TIP);
        render();
    }
    function onOnline() {
        render();
        prepareMapArt();
        void registerWhenOnline();
    }
    function dispose(event) {
        if (event.persisted) return;
        disposed = true;
        pwa?.dispose();
        button.removeEventListener('click', onInstall);
        window.removeEventListener('appinstalled', onInstalled);
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', render);
        standalone.removeEventListener('change', render);
        controller?.removeEventListener('controllerchange', prepareMapArt);
        window.removeEventListener('pagehide', dispose);
    }

    button.addEventListener('click', onInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', render);
    standalone.addEventListener('change', render);
    controller?.addEventListener('controllerchange', prepareMapArt);
    window.addEventListener('pagehide', dispose);
    render();
    prepareMapArt();
    void registerWhenOnline();
}
