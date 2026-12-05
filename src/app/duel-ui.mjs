import { openPracticeDuel } from './duel-practice.mjs';
import { t } from './locale.mjs';

const STATUS = {
    connecting: t({ ko: '상대를 기다리고 있어요.', en: 'Waiting for opponent.' }),
    open: t({
        ko: '상대와 연결됐어요. 경기를 준비하고 있어요.',
        en: 'Opponent connected. Preparing the match.',
    }),
    synchronizing: t({ ko: '경기 상태를 맞추고 있어요.', en: 'Synchronizing the match.' }),
    recovering: t({ ko: '경기 상태를 복구하고 있어요.', en: 'Recovering the match state.' }),
    disconnected: t({ ko: '상대와의 연결이 끊겼어요.', en: 'Opponent disconnected.' }),
    interrupted: t({
        ko: '연결이 잠시 끊겼어요. 다시 연결하고 있어요.',
        en: 'Connection interrupted. Reconnecting.',
    }),
    'peer-interrupted': t({
        ko: '연결이 잠시 끊겼어요. 다시 연결하고 있어요.',
        en: 'Connection interrupted. Reconnecting.',
    }),
    failed: t({ ko: '상대와 연결하지 못했어요.', en: 'Could not connect to opponent.' }),
    closed: t({ ko: '방 연결이 종료됐어요.', en: 'Room closed.' }),
    'peer-disconnected': t({
        ko: '상대와의 연결이 종료됐어요.',
        en: 'Connection to opponent closed.',
    }),
};

function connectionError(error) {
    if (error?.code === 'version-mismatch')
        return t({
            ko: '상대와 게임 버전이 달라요. 둘 다 새로고침한 뒤 다시 시도하세요.',
            en: 'Game versions differ. Both players should reload and try again.',
        });
    if (error?.code === 'timeout')
        return t({
            ko: '상대를 찾지 못했어요. 방 코드를 확인한 뒤 다시 시도하세요.',
            en: 'Opponent not found. Check the room code and try again.',
        });
    return t({
        ko: '방에 연결하지 못했어요. 잠시 뒤 다시 시도하세요.',
        en: 'Could not join the room. Try again shortly.',
    });
}

function setText(node, value) {
    const next = String(value);
    if (node.textContent !== next) node.textContent = next;
}

export function installDuelUI({ onEnter, onFrame, onStopInput, onResult, onExit }) {
    const $ = (id) => document.getElementById(id);
    const picker = $('duel-picker');
    const pickerStatus = $('duel-picker-status');
    const friend = $('duel-friend');
    const practice = $('duel-practice');
    const practiceLevel = $('duel-practice-level');
    const lobby = $('duel-lobby');
    const host = $('duel-host');
    const join = $('duel-join');
    const code = $('duel-code');
    const room = $('duel-room');
    const copy = $('duel-copy');
    const lobbyStatus = $('duel-lobby-status');
    const offline = $('duel-offline');
    const offlineText = t({
        ko: '친구 대전은 인터넷 연결이 필요해요.',
        en: 'Friend duels require an internet connection.',
    });
    let active = null;
    let lobbyEnabled = true;

    function updateConnectivity() {
        const connected = navigator.onLine !== false;
        friend.disabled = !connected;
        offline.hidden = connected;
        host.disabled = !lobbyEnabled || !connected;
        for (const field of join.elements) field.disabled = !lobbyEnabled || !connected;
        if (!connected && !active && !lobby.hidden) setText(lobbyStatus, offlineText);
        else if (connected && lobbyStatus.textContent === offlineText) setText(lobbyStatus, '');
    }

    function setLobbyEnabled(enabled) {
        lobbyEnabled = enabled;
        updateConnectivity();
    }

    function resetMatch() {
        const previous = active;
        active = null;
        previous?.abort.abort();
        previous?.controller?.close();
        room.hidden = true;
        copy.hidden = true;
        room.textContent = '';
        setLobbyEnabled(true);
        setText(lobbyStatus, '');
        updateConnectivity();
    }

    function exit() {
        const returnTo = active?.practice ? practice : host;
        resetMatch();
        onExit();
        returnTo.focus({ preventScroll: true });
    }

    function retry() {
        const previous = active;
        if (!previous?.finished) return;
        const isPractice = previous.practice;
        exit();
        if (isPractice) void start('practice', undefined, previous.difficulty);
        else host.focus({ preventScroll: true });
    }

    function leaveLobby() {
        resetMatch();
        setText(pickerStatus, '');
        picker.hidden = false;
        lobby.hidden = true;
    }

    async function start(role, roomCode, difficulty = practiceLevel.value) {
        if (active) return;
        const isPractice = role === 'practice';
        if (!isPractice && navigator.onLine === false) {
            setText(lobbyStatus, offlineText);
            return;
        }
        const attempt = {
            abort: new AbortController(),
            controller: null,
            connected: false,
            game: null,
            side: role === 'join' ? 1 : 0,
            finished: false,
            practice: isPractice,
            difficulty: isPractice ? difficulty : null,
            status: '',
        };
        active = attempt;
        if (!isPractice) {
            setLobbyEnabled(false);
            setText(
                lobbyStatus,
                role === 'host'
                    ? t({ ko: '방을 만들고 있어요.', en: 'Creating room.' })
                    : t({ ko: '방에 참가하고 있어요.', en: 'Joining room.' }),
            );
        }
        try {
            const openMatch = isPractice
                ? openPracticeDuel
                : (await import('./duel-network.mjs')).openDuel;
            if (active !== attempt) return;
            attempt.controller = openMatch({
                role,
                code: roomCode,
                difficulty: attempt.difficulty,
                version: $('product-version').textContent.trim(),
                signal: attempt.abort.signal,
                onRoom(value) {
                    if (active !== attempt || role !== 'host') return;
                    setText(room, value);
                    room.hidden = false;
                    copy.hidden = false;
                },
                onStatus(value, error) {
                    if (active !== attempt || attempt.finished) return;
                    if (isPractice && value === 'failed' && !attempt.game) {
                        failed(error);
                        return;
                    }
                    if (isPractice && value === 'failed')
                        console.error('Duck Bowling practice stopped', error);
                    const state = typeof value === 'string' ? value : value?.state;
                    if (state === 'running' || state === 'ready' || state === 'playing') {
                        attempt.connected = true;
                        attempt.status = '';
                        if (!attempt.game) setText(lobbyStatus, STATUS.open);
                    } else if (Object.hasOwn(STATUS, state)) {
                        attempt.connected = false;
                        attempt.status = isPractice
                            ? t({
                                  ko: '연습 경기를 계속할 수 없어요.',
                                  en: 'Cannot continue the practice match.',
                              })
                            : STATUS[state];
                        if (attempt.game) {
                            onStopInput();
                            onFrame();
                        } else setText(lobbyStatus, attempt.status);
                    }
                },
                onFrame({ game, side, confirmedTick }) {
                    if (active !== attempt) return;
                    const first = attempt.game === null;
                    attempt.game = game;
                    attempt.side = side;
                    attempt.confirmedTick = confirmedTick;
                    if (first) onEnter();
                    onFrame();
                },
                onResult(value) {
                    if (active !== attempt || attempt.finished) return;
                    attempt.finished = true;
                    onStopInput();
                    onResult(value);
                },
            });
            void attempt.controller.opened.then(() => {
                if (active !== attempt) return;
                attempt.connected = true;
            }, failed);
        } catch (error) {
            failed(error);
        }

        function failed(error) {
            if (active !== attempt) return;
            resetMatch();
            if (isPractice) {
                console.error('Duck Bowling practice could not start', error);
                setText(
                    pickerStatus,
                    t({
                        ko: '연습 경기를 열지 못했어요. 다시 시도해 주세요.',
                        en: 'Could not start practice. Try again.',
                    }),
                );
            } else {
                setText(lobbyStatus, connectionError(error));
            }
            (isPractice ? practice : host).focus({ preventScroll: true });
        }
    }

    friend.addEventListener('click', () => {
        picker.hidden = true;
        lobby.hidden = false;
        host.focus({ preventScroll: true });
    });
    practice.addEventListener('click', () => {
        setText(pickerStatus, '');
        void start('practice');
    });
    function backToPicker() {
        leaveLobby();
        friend.focus({ preventScroll: true });
    }
    $('duel-back').addEventListener('click', backToPicker);
    lobby.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        backToPicker();
    });
    host.addEventListener('click', () => start('host'));
    join.addEventListener('submit', (event) => {
        event.preventDefault();
        const value = code.value.trim();
        if (!/^\d{4}$/.test(value)) {
            setText(
                lobbyStatus,
                t({ ko: '숫자 네 자리 방 코드를 입력하세요.', en: 'Enter a 4-digit room code.' }),
            );
            code.focus();
            return;
        }
        start('join', value);
    });
    copy.addEventListener('click', async () => {
        const attempt = active;
        try {
            await navigator.clipboard.writeText(room.textContent);
            if (active === attempt && !attempt?.game && !lobby.hidden)
                setText(
                    lobbyStatus,
                    t({
                        ko: '방 코드를 복사했어요. 친구가 참가하면 시작합니다.',
                        en: 'Room code copied. The match starts when your friend joins.',
                    }),
                );
        } catch {
            if (active === attempt && !attempt?.game && !lobby.hidden)
                setText(
                    lobbyStatus,
                    t({
                        ko: '화면에 표시된 방 코드를 친구에게 알려주세요.',
                        en: 'Share the displayed room code with your friend.',
                    }),
                );
        }
    });
    window.addEventListener('online', updateConnectivity);
    window.addEventListener('offline', updateConnectivity);
    updateConnectivity();
    window.addEventListener('pagehide', () => {
        if (active?.game) exit();
        else leaveLobby();
    });
    $('duel-tab').hidden = false;
    return {
        get match() {
            return active?.game ? active : null;
        },
        exit,
        retry,
        leaveLobby,
    };
}
