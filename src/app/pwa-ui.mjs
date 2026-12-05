import { registerPwa } from '@bloom-gamekit/pwa';
import { ROUTES } from '../domain/arena.mjs';
import { t } from './locale.mjs';

const OFFLINE_TIP = {
    ko: '설치 후 인터넷에 연결된 상태로 한 번 더 열면 오프라인에서도 플레이할 수 있어요.',
    en: 'After installing, open the game once more online to enable offline play.',
};

export function installPwaUI() {
    const panel = document.getElementById('pwa-panel');
    const button = document.getElementById('pwa-install');
    const status = document.getElementById('pwa-status');
    const offline = document.getElementById('pwa-offline');
    const standalone = matchMedia('(display-mode: standalone)');
    const ios =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const controller = navigator.serviceWorker;
    let installed = false;
    let installing = false;
    let registrationFailed = false;

    function render() {
        const runningAsApp = installed || standalone.matches || navigator.standalone === true;
        const connected = navigator.onLine !== false;
        button.hidden = runningAsApp || installing || !connected || !(pwa.installable || ios);
        status.hidden = !status.textContent;
        offline.hidden = connected;
        panel.hidden = button.hidden && status.hidden && offline.hidden;
    }

    function prepareMapArt() {
        if (!controller?.controller || navigator.onLine === false) return;
        // Map cards are lazy images. Read them through the shared runtime-cache policy
        // during a controlled visit, so an offline run does not lose the selection art.
        for (const route of ROUTES)
            void fetch(route.card.src, { cache: 'no-cache' }).catch(() => {});
    }

    const pwa = registerPwa({
        serviceWorker: './sw.js',
        onInstallable: render,
        onError(error) {
            registrationFailed = true;
            console.warn('Duck Bowling PWA registration failed', error);
        },
    });

    async function onInstall() {
        if (installing || installed || standalone.matches || navigator.standalone === true) return;
        if (!pwa.installable) {
            if (ios) {
                status.textContent =
                    t({
                        ko: '공유 메뉴에서 ‘홈 화면에 추가’를 선택하세요.',
                        en: 'Open the Share menu and choose Add to Home Screen.',
                    }) + (registrationFailed ? '' : ' ' + t(OFFLINE_TIP));
            }
            render();
            return;
        }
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
            status.textContent = t({
                ko: '브라우저 메뉴에서 앱 설치를 다시 시도하세요.',
                en: 'Try installing again from your browser menu.',
            });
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
    }
    function dispose(event) {
        if (event.persisted) return;
        pwa.dispose();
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
}
