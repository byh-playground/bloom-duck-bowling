import { createLoop } from '@bloom-gamekit/simloop';
import { ROUTES, isRouteUnlocked, routeDefinition } from '../domain/arena.mjs';
import { BOWLERS, DEFAULT_BOWLER } from '../domain/bowlers.mjs';
import { STEP_SECONDS, TICK_RATE_HZ, MAX_FRAME_STEPS } from '../domain/timing.mjs';
import { installDuelUI } from './duel-ui.mjs';
import { bindTabs, button, message, renderMapCards } from './front-menu.mjs';
import { CampaignGame, AUGMENTS, STAGES } from '../domain/campaign.mjs';
import {
    defaultProfile,
    loadProfile,
    saveProfile,
    recordRun,
    resetProfile,
} from './progression.mjs';
import { BowlingInput } from '../input/input.mjs';
import { MovementInput } from '../input/movement-input.mjs';
import { render, project, renderHomeDuck } from '../presentation/render.mjs';
import { DUEL_TEAMS, renderDuel } from '../presentation/duel-view.mjs';
import { createBowlingAudio } from '../presentation/audio.mjs';
import { DUCK_COMBAT } from '../domain/combat-clock.mjs';
import { DUEL_SCORE_GOAL } from '../domain/duel.mjs';
import { DUEL_SPECIAL_KILLS } from '../domain/duel-pins.mjs';
import { duckAimOpen, duckDashOpen } from '../domain/duck-recoil.mjs';
import { renderThrowPad } from '../presentation/throw-pad.mjs';
import { firstRunHint } from './first-run.mjs';
import { campaignHUD, createDiagnosticSampler } from './campaign-hud.mjs';
import { augmentSynergy } from './augment-guide.mjs';
import { LOCALE, t } from './locale.mjs';
const SHOT_LABELS = {
    basic: [t({ ko: '기본 공', en: 'Basic ball' }), t({ ko: '균형', en: 'Balanced' })],
    heavy: [t({ ko: '무거운 공', en: 'Heavy ball' }), t({ ko: '강한 충돌', en: 'Strong impact' })],
    rubber: [
        t({ ko: '고무 공', en: 'Rubber ball' }),
        t({ ko: '강한 벽 반사', en: 'High rebound' }),
    ],
    spinner: [t({ ko: '회전 공', en: 'Spin ball' }), t({ ko: '깊은 훅', en: 'Deep hook' })],
};
const TRANSFER_NOTICE_MS = 2000;
// QA can supply a real-physics driver and faster clock; the shipped entry uses defaults.
export function startBowling({ beforeStep = null, stepRate = 1, seed, showcaseDemo = false } = {}) {
    const $ = (id) => document.getElementById(id),
        canvas = $('game'),
        ctx = canvas.getContext('2d'),
        throwPad = $('throw-pad'),
        throwCtx = throwPad.getContext('2d');
    renderHomeDuck($('home-duck').getContext('2d'));
    const audio = showcaseDemo ? null : createBowlingAudio();
    if (audio)
        for (const type of ['pointerdown', 'keydown', 'click']) {
            document.addEventListener(
                type,
                (event) => {
                    if (event.isTrusted) void audio.unlock();
                },
                { capture: true, passive: true },
            );
        }
    window.addEventListener('pagehide', (event) => {
        if (!event.persisted) {
            loop.stop();
            void audio?.dispose();
        }
    });
    let storage = null;
    try {
        if (!showcaseDemo) storage = window.localStorage;
    } catch {
        // 저장이 차단된 브라우저에서도 이번 판은 메모리에서 실행한다.
    }
    const menuButton = $('menu'),
        menuDialog = $('menu-dialog'),
        menuPanel = $('menu-panel');
    const gameScreen = $('game-screen'),
        gameControls = gameScreen.querySelector('.move-controls');
    const opponentCourt = $('opponent-court');
    const opponentCanvas = $('opponent-game');
    const opponentContext = opponentCanvas.getContext('2d');
    const incomingTransfer = $('duel-incoming');
    const outgoingTransfer = $('duel-outgoing');
    function healthMeter(health) {
        const lifePips = Array.from({ length: DUCK_COMBAT.hitsToDefeat }, () => {
            const pip = document.createElement('i');
            pip.className = 'life-pip';
            pip.setAttribute('aria-hidden', 'true');
            return pip;
        });
        health.append(...lifePips);
        health.setAttribute('aria-valuemin', '0');
        health.setAttribute('aria-valuemax', String(DUCK_COMBAT.maxHp));
        return (hp) => {
            health.setAttribute('aria-valuenow', String(Math.ceil(hp)));
            const remaining = hp / DUCK_COMBAT.damagePerHit;
            health.classList.toggle('critical', remaining <= 1);
            lifePips.forEach((pip, i) =>
                pip.style.setProperty(
                    '--life-fill',
                    `${100 * Math.max(0, Math.min(1, remaining - i))}%`,
                ),
            );
        };
    }
    const health = $('health');
    const updateHealth = healthMeter(health);
    function scoreMeter(id, team) {
        const box = $(id + '-score');
        const value = $(id + '-score-value');
        const progress = $(id + '-score-progress');
        box.style.setProperty('--team-ink', team.ink);
        box.style.setProperty('--team-fill', team.light);
        progress.max = DUEL_SCORE_GOAL;
        return {
            box,
            progress,
            update(score) {
                setText(value, `${score} / ${DUEL_SCORE_GOAL}`);
                if (progress.value !== Math.min(score, DUEL_SCORE_GOAL)) progress.value = score;
            },
        };
    }
    const localScore = scoreMeter('local', DUEL_TEAMS.local);
    const opponentScore = scoreMeter('opponent', DUEL_TEAMS.opponent);
    const bowlerSelect = $('bowler-select');
    if (!showcaseDemo && BOWLERS.length > 1) {
        bowlerSelect.replaceChildren(
            ...BOWLERS.map(({ id, labelText }) => {
                const option = message('option', t(labelText));
                option.value = id;
                return option;
            }),
        );
        bowlerSelect.value = DEFAULT_BOWLER;
        $('bowler-picker').hidden = false;
    }
    const newGame = (route, unlocks, openingGuide) =>
        new CampaignGame(seed ?? 42, {
            route,
            unlocks,
            bowler: bowlerSelect.value || DEFAULT_BOWLER,
            expedition: true,
            openingGuide,
            onEvent: audio
                ? (kind, impulse, feedbackStrength) => {
                      const strength =
                          feedbackStrength ??
                          (impulse === undefined ? 1 : Math.min(1, 0.35 + impulse / 500));
                      audio.play(kind, strength);
                  }
                : undefined,
            shotSeed: seed ?? crypto.getRandomValues(new Uint32Array(1))[0],
        });
    let profile = showcaseDemo ? { ...defaultProfile(), unlocks: ['storm'] } : loadProfile(storage),
        game = null,
        aim = null,
        recorded = false,
        overlayKey = '',
        menuPage = null,
        saveFailed = false,
        frameNumber = 0,
        displayedShot,
        showcaseOpen = false,
        mutedBeforeShowcase = false;
    audio?.setMuted(profile.muted ?? false);
    let duel = null;
    let guideActive = false;
    let personalBests = [];
    let campaignKeys;
    let moveX = 0;
    let moveY = 0;
    const inputMetrics = [];
    const sampleDiagnostics = createDiagnosticSampler();
    const diagnostics = $('summary');
    let lastPublishedProfile;
    function publishProfile() {
        if (profile !== lastPublishedProfile) {
            diagnostics.dataset.profile = JSON.stringify(profile);
            lastPublishedProfile = profile;
        }
    }
    const matchPlayer = (match = duel?.match) => match?.game.players[match.side] ?? game;
    const canPlay = () => {
        const match = duel?.match;
        return (
            !showcaseOpen &&
            !menuPage &&
            (match ? match.connected && !match.finished : game?.phase === 'playing')
        );
    };
    function setDuelMove() {
        const match = duel?.match;
        const held = !aim && canPlay();
        if (match) match.controller.setMove(held ? moveX : 0, held ? moveY : 0);
    }
    const input = new BowlingInput(throwPad, {
        coordinateScale: 2,
        keyboardTarget: canvas,
        getBalls: () => matchPlayer()?.balls ?? [],
        getBoss: () => matchPlayer()?.boss,
        enabled: () => {
            const boss = matchPlayer()?.boss;
            return canPlay() && boss.hp > 0 && !boss.delivery && duckAimOpen(boss);
        },
        project,
        onAim: (a) => {
            if (a) for (const m of inputMetrics) if (m.firstMovementMs === null) m.cancelled = true;
            aim = a;
            game?.setAim(a);
            setDuelMove();
        },
        onLaunch: (id, vx, vy, spin = 0) => {
            if (duel?.match) duel.match.controller.throw(vx, vy, spin);
            else game.launch(id, vx, vy, spin);
        },
    });
    const movement = new MovementInput({
        stick: $('move-stick'),
        enabled: canPlay,
        onMove(x, y) {
            moveX = x;
            moveY = y;
            game?.setMove(x, y);
            setDuelMove();
        },
        onDash: (event = {}) => {
            const match = duel?.match;
            if (match) {
                const player = matchPlayer(match);
                if (player.dashCharges <= 0 || !duckDashOpen(player.boss)) return false;
                if (!match.controller.dash(moveX, moveY)) return false;
                input.cancel();
                return true;
            }
            const at = performance.now(),
                from = { x: game.boss.x, y: game.boss.y };
            if (!game.dash()) return false;
            input.cancel();
            for (const m of inputMetrics) if (m.firstMovementMs === null) m.cancelled = true;
            inputMetrics.push({
                source: event.source || 'unknown',
                eventToDashMs: Number.isFinite(event.eventTimeStamp)
                    ? Math.max(0, at - event.eventTimeStamp)
                    : null,
                requestAt: at,
                frame: frameNumber,
                x: from.x,
                y: from.y,
                synchronousRemaining: game.boss.dashRemaining,
                firstMovementMs: null,
                firstMovementFrames: null,
            });
            if (inputMetrics.length > 12) inputMetrics.shift();
            return true;
        },
    });
    function persistRun() {
        if (showcaseDemo || recorded || !game) return [];
        const previousUnlocks = profile.unlocks;
        const previous = profile.mapRecords?.[game.route];
        profile = recordRun(profile, {
            stage: game.stageIndex + 1,
            won: game.phase === 'won',
            total: game.expedition?.roomCount ?? STAGES.length,
            route: game.route,
            cleared: game.stageClears,
            kills: game.stats.kills,
            combo: game.scoring.best,
            strikes: game.scoring.strikes,
            elapsedMs: Math.round(game.elapsed * 1000),
        });
        const current = profile.mapRecords[game.route];
        personalBests = [
            ['bestCleared', t({ ko: '구역', en: 'Areas' })],
            ['bestKills', t({ ko: '핀 처치', en: 'Pins knocked down' })],
            ['bestCombo', t({ ko: '콤보', en: 'Combo' })],
            ['bestStrikes', t({ ko: '스트라이크', en: 'Strikes' })],
        ]
            .filter(([key]) => current[key] > (previous?.[key] ?? 0))
            .map(([, label]) => label);
        if (current.bestWinMs && (!previous?.bestWinMs || current.bestWinMs < previous.bestWinMs))
            personalBests.push(t({ ko: '완주 시간', en: 'Clear time' }));
        recorded = true;
        saveFailed = saveProfile(storage, profile) === false;
        return ROUTES.filter(
            (route) =>
                !isRouteUnlocked(route, previousUnlocks) && isRouteUnlocked(route, profile.unlocks),
        ).map((route) => t(route.unlockNoticeText));
    }
    function clearInput() {
        movement.reset();
        input.cancel();
        duel?.match?.controller.clearInput();
        loop.resetTiming();
    }
    function setScreen(screen) {
        for (const name of ['home', 'maps', 'game']) {
            $(name + '-screen').hidden = name !== screen;
        }
        audio?.setBackground(screen === 'game' ? 'playing' : 'home');
    }
    function showHome() {
        duel?.leaveLobby();
        setScreen('home');
        $('play').focus({ preventScroll: true });
    }
    function showMaps(unlockNotices = []) {
        renderMapCards($('map-cards'), profile.unlocks, startRun);
        const notice = $('map-notice');
        notice.hidden = !unlockNotices.length;
        notice.textContent = unlockNotices.join(' ');
        setScreen('maps');
        selectMode($('campaign-tab'));
        $('maps-title').focus({ preventScroll: true });
    }
    function startRun(route) {
        clearInput();
        inputMetrics.length = 0;
        sampleDiagnostics.reset();
        guideActive = !showcaseDemo && route === 'grove' && !profile.introComplete;
        game = newGame(route, profile.unlocks, guideActive);
        input.keyAngle = -Math.PI / 2;
        input.keyPower = 0.7;
        displayedShot = undefined;
        recorded = false;
        personalBests = [];
        overlayKey = '';
        setScreen('game');
        update();
        if (!showcaseDemo) {
            canvas.focus({ preventScroll: true });
            loop.start();
        }
    }
    function completeGuide() {
        if (!guideActive) return;
        guideActive = false;
        if (game) game.openingGuide = false;
        profile = { ...profile, introComplete: true };
        saveFailed = saveProfile(storage, profile) === false;
    }
    function renderGuide(s) {
        if (guideActive && s?.stageIndex > 0) completeGuide();
        const hint = guideActive ? firstRunHint(s) : null;
        $('first-run-guide').hidden = !hint;
        if (hint) setText($('first-run-text'), t(hint.text));
        if (hint?.target && !menuPage && !showcaseOpen)
            gameScreen.dataset.guideTarget = hint.target;
        else delete gameScreen.dataset.guideTarget;
    }
    $('first-run-skip').addEventListener('click', () => {
        completeGuide();
        update();
        canvas.focus({ preventScroll: true });
    });
    function leaveRun() {
        guideActive = false;
        renderGuide(null);
        const unlockNotices = game.elapsed > 1 ? persistRun() : [];
        clearInput();
        game = null;
        loop.stop();
        showMenu(null);
        showMaps(unlockNotices);
    }
    if (!showcaseDemo) {
        duel = installDuelUI({
            onEnter: enterDuel,
            onFrame: renderDuelFrame,
            onStopInput: clearInput,
            onResult: showDuelResult,
            onExit: leaveDuel,
        });
    }
    const selectMode = bindTabs(document.querySelector('.start-tabs'), (tab) => {
        if (tab.id !== 'duel-tab') duel?.leaveLobby();
    });
    $('play').addEventListener('click', () => showMaps());
    $('maps-back').addEventListener('click', showHome);
    $('home-settings').addEventListener('click', () => openSettings(null));
    $('maps-screen').addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        showHome();
    });
    function overlayTitle(overlay, label) {
        const heading = message('h2', label);
        heading.id = 'overlay-title';
        overlay.append(heading);
    }
    function showMenu(page, focusLabel = null) {
        const wasOpen = menuPage !== null;
        menuPage = page;
        duel?.match?.controller.setPaused?.(Boolean(page));
        audio?.setBackground(game || duel?.match ? (page ? 'paused' : 'playing') : 'home');
        if (page) {
            if (!wasOpen) clearInput();
            menuPanel.scrollTop = 0;
            menuPanel.replaceChildren();
            const title = message('h2', page.title);
            title.id = 'menu-title';
            menuPanel.append(title);
            const defaultFocus = page.render(menuPanel);
            const preferred =
                Array.from(menuPanel.querySelectorAll('button')).find(
                    (el) => el.textContent === focusLabel,
                ) ?? defaultFocus;
            if (!wasOpen) {
                preferred.setAttribute('autofocus', '');
                menuDialog.showModal();
            } else preferred.focus({ preventScroll: true });
        } else if (wasOpen) {
            loop.resetTiming();
            menuDialog.close();
        }
        update();
    }
    function backFromMenu() {
        if (menuPage) showMenu(menuPage.parent, menuPage.focusOnBack);
    }
    function openMenu() {
        const match = duel?.match;
        if (menuPage || (match ? match.finished : !game || ['won', 'lost'].includes(game.phase)))
            return;
        const page = {
            title:
                match && !match.practice
                    ? t({ ko: '대전 메뉴', en: 'Duel menu' })
                    : t({ ko: '일시정지', en: 'Paused' }),
            parent: null,
            render(o) {
                const resume = button(t({ ko: '계속하기', en: 'Resume' }), backFromMenu, 'primary');
                if (match && !match.practice)
                    o.append(
                        message(
                            'p',
                            t({
                                ko: '대전은 계속 진행돼요.',
                                en: 'The duel continues while this menu is open.',
                            }),
                        ),
                    );
                o.append(
                    resume,
                    button(t({ ko: '설정', en: 'Settings' }), () => openSettings(page)),
                    button(t({ ko: '이번 판 끝내기', en: 'End this run' }), () =>
                        confirmEndRun(page),
                    ),
                );
                return resume;
            },
        };
        showMenu(page);
    }
    function openSettings(parent) {
        const page = {
            title: t({ ko: '설정', en: 'Settings' }),
            parent,
            focusOnBack: t({ ko: '설정', en: 'Settings' }),
            render(o) {
                const controls = button(t({ ko: '조작법', en: 'Controls' }), () =>
                    openControls(page),
                );
                o.append(controls);
                if (!game && !duel?.match) {
                    o.append(
                        button(LOCALE.locale === 'ko' ? 'Language: English' : '언어: 한국어', () =>
                            LOCALE.choose(LOCALE.locale === 'ko' ? 'en' : 'ko'),
                        ),
                    );
                    const guide = button(
                        profile.introComplete
                            ? t({ ko: '첫 플레이 안내 켜기', en: 'Enable first-play guide' })
                            : t({ ko: '첫 플레이 안내 끄기', en: 'Disable first-play guide' }),
                        () => {
                            profile = { ...profile, introComplete: !profile.introComplete };
                            saveFailed = saveProfile(storage, profile) === false;
                            guide.textContent = profile.introComplete
                                ? t({ ko: '첫 플레이 안내 켜기', en: 'Enable first-play guide' })
                                : t({ ko: '첫 플레이 안내 끄기', en: 'Disable first-play guide' });
                        },
                    );
                    o.append(guide);
                }
                if (audio) {
                    const sound = button(t({ ko: '소리', en: 'Sound' }), () => {
                        audio.setMuted(!audio.muted);
                        profile = { ...profile, muted: audio.muted };
                        saveFailed = saveProfile(storage, profile) === false;
                        updateSoundToggle();
                    });
                    const updateSoundToggle = () => {
                        sound.setAttribute('aria-pressed', String(!audio.muted));
                        sound.textContent = audio.muted
                            ? t({ ko: '소리 꺼짐', en: 'Sound off' })
                            : t({ ko: '소리 켜짐', en: 'Sound on' });
                    };
                    sound.setAttribute('aria-label', t({ ko: '소리', en: 'Sound' }));
                    updateSoundToggle();
                    o.append(sound);
                }
                o.append(
                    button(t({ ko: '기록과 해금', en: 'Records & unlocks' }), () =>
                        openRecords(page),
                    ),
                    button(t({ ko: '돌아가기', en: 'Back' }), backFromMenu, 'subtle'),
                );
                return controls;
            },
        };
        showMenu(page);
    }
    function openControls(parent) {
        showMenu({
            title: t({ ko: '조작법', en: 'Controls' }),
            parent,
            focusOnBack: t({ ko: '조작법', en: 'Controls' }),
            render(o) {
                o.append(
                    message(
                        'p',
                        t({
                            ko: '터치: 왼쪽 방향 패드를 길게 누르면 연속 대시. 오른쪽에서 밀고 놓으면 투구, 끝을 휘면 훅.',
                            en: 'Touch: Hold the left direction pad to dash repeatedly. Swipe and release on the right to roll; bend the end for a hook.',
                        }),
                    ),
                    message(
                        'p',
                        t({
                            ko: '키보드: WASD로 대시. 경기장이나 투구 영역에 초점을 두고 방향키로 조준, Space 또는 Enter로 투구.',
                            en: 'Keyboard: WASD to dash. Focus the court or roll pad, aim with arrow keys, and roll with Space or Enter.',
                        }),
                    ),
                );
                const back = button(t({ ko: '돌아가기', en: 'Back' }), backFromMenu, 'primary');
                o.append(back);
                return back;
            },
        });
    }
    function confirmEndRun(parent) {
        const isDuel = Boolean(duel?.match);
        showMenu({
            title: t({ ko: '이번 판을 끝낼까요?', en: 'End this run?' }),
            parent,
            focusOnBack: t({ ko: '이번 판 끝내기', en: 'End this run' }),
            render(o) {
                const cancel = button(t({ ko: '취소', en: 'Cancel' }), backFromMenu, 'primary');
                o.append(
                    message(
                        'p',
                        isDuel
                            ? t({
                                  ko: '경기를 끝내고 대전 선택으로 돌아가요.',
                                  en: 'End the match and return to duel modes.',
                              })
                            : t({
                                  ko: '지금 도전은 이어 할 수 없어요. 끝내면 맵 선택으로 돌아가요.',
                                  en: 'This run cannot be resumed. Ending it returns you to map selection.',
                              }),
                    ),
                    cancel,
                    button(
                        t({ ko: '끝내기', en: 'End run' }),
                        isDuel ? duel.exit : leaveRun,
                        'danger',
                    ),
                );
                return cancel;
            },
        });
    }
    function openRecords(parent = null) {
        const page = {
            title: t({ ko: '기록과 해금', en: 'Records & unlocks' }),
            parent,
            focusOnBack: t({ ko: '기록과 해금', en: 'Records & unlocks' }),
            render(o) {
                return renderRecords(o, page);
            },
        };
        showMenu(page);
    }
    function renderRecords(o, page) {
        o.append($('game-intro').content.cloneNode(true));
        o.append(
            message(
                'p',
                t({
                    ko: `최고 ${profile.bestStage}구역 · 완주 ${profile.wins}회`,
                    en: `Best area ${profile.bestStage} · Clears ${profile.wins}`,
                }),
            ),
        );
        const spinner = profile.unlocks.includes('spinner');
        const unlockSummary = [
            spinner
                ? t({
                      ko: '회전 공: 다음 판부터 등장',
                      en: 'Spin ball: available from your next run',
                  })
                : t({ ko: '3구역 도달: 회전 공 해금', en: 'Reach area 3 to unlock the spin ball' }),
            ...ROUTES.filter((route) => route.unlock).map((route) =>
                isRouteUnlocked(route, profile.unlocks)
                    ? t({
                          ko: `${t(route.labelText)}: 열림`,
                          en: `${t(route.labelText)}: Unlocked`,
                      })
                    : t({
                          ko: `${route.unlockAt}구역 도달: ${t(route.labelText)} 해금`,
                          en: `Reach area ${route.unlockAt}: unlock ${t(route.labelText)}`,
                      }),
            ),
        ];
        o.append(message('small', unlockSummary.join('\n')));
        for (const route of ROUTES) {
            const best = profile.mapRecords?.[route.id];
            if (!best?.runs) continue;
            o.append(
                message(
                    'p',
                    t({
                        ko: `${t(route.labelText)} · ${best.bestCleared}/${route.trail.length} 구역 · 최고 ${best.bestCombo}콤보 · 스트라이크 ${best.bestStrikes}회`,
                        en: `${t(route.labelText)} · Areas ${best.bestCleared}/${route.trail.length} · Best combo ${best.bestCombo} · Strikes ${best.bestStrikes}`,
                    }),
                ),
            );
        }
        if (game?.augments.length) {
            const names = game.augments.map((id) => {
                const augment = AUGMENTS.find((a) => a.id === id);
                return augment ? t(augment.nameText) : id;
            });
            o.append(
                message(
                    'small',
                    t({ ko: '이번 판 증강: ', en: 'Augments this run: ' }) + names.join(' · '),
                ),
            );
        }
        const back = button(t({ ko: '돌아가기', en: 'Back' }), backFromMenu, 'primary');
        if (saveFailed)
            o.append(
                message(
                    'p',
                    t({
                        ko: '이 브라우저에 기록을 저장하지 못했어요.',
                        en: 'Could not save records in this browser.',
                    }),
                ),
            );
        o.append(back);
        o.append(
            button(
                t({ ko: '기록 초기화', en: 'Reset records' }),
                () =>
                    showMenu({
                        title: t({ ko: '기록을 초기화할까요?', en: 'Reset your records?' }),
                        parent: page,
                        focusOnBack: t({ ko: '기록 초기화', en: 'Reset records' }),
                        render(confirm) {
                            const cancel = button(
                                t({ ko: '취소', en: 'Cancel' }),
                                backFromMenu,
                                'primary',
                            );
                            confirm.append(
                                message(
                                    'p',
                                    t({
                                        ko: '기록과 해금이 지워져요.',
                                        en: 'Records and unlocks will be erased.',
                                    }),
                                ),
                                cancel,
                                button(
                                    t({ ko: '기록과 해금 지우기', en: 'Erase records & unlocks' }),
                                    () => {
                                        const ok = resetProfile(storage);
                                        if (ok) {
                                            profile = { ...defaultProfile(), muted: profile.muted };
                                            personalBests = [];
                                            // A run on a previously unlocked map can finish, but
                                            // it cannot repopulate progress that was just erased.
                                            recorded =
                                                game?.phase === 'won' ||
                                                game?.phase === 'lost' ||
                                                Boolean(game && routeDefinition(game.route).unlock);
                                        }
                                        saveFailed = !ok || saveProfile(storage, profile) === false;
                                        backFromMenu();
                                    },
                                    'danger',
                                ),
                            );
                            return cancel;
                        },
                    }),
                'subtle',
            ),
        );
        return back;
    }
    menuButton.addEventListener('click', openMenu);
    menuDialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        backFromMenu();
    });
    let backdropDown = false;
    menuDialog.addEventListener('pointerdown', (event) => {
        backdropDown = event.target === menuDialog;
    });
    menuDialog.addEventListener('pointercancel', () => {
        backdropDown = false;
    });
    menuDialog.addEventListener('click', (event) => {
        const dismiss = backdropDown && event.target === menuDialog;
        backdropDown = false;
        if (dismiss) backFromMenu();
    });
    document.addEventListener('visibilitychange', () => {
        if (
            !showcaseDemo &&
            !showcaseOpen &&
            document.hidden &&
            !menuPage &&
            (game?.phase === 'playing' || (duel?.match?.practice && !duel.match.finished))
        )
            openMenu();
    });
    if (audio) {
        window.addEventListener('bloom-showcase-opened', () => {
            showcaseOpen = true;
            if (menuPage) showMenu(null);
            clearInput();
            mutedBeforeShowcase = audio.muted;
            audio.setMuted(true);
        });
        window.addEventListener('bloom-showcase-closed', () => {
            showcaseOpen = false;
            loop.resetTiming();
            audio.setMuted(mutedBeforeShowcase);
        });
    }
    function renderAugments(o) {
        o.append(
            message(
                'small',
                game.expedition
                    ? t({
                          ko: `${t(game.expedition.room.titleText)} 정리`,
                          en: `${t(game.expedition.room.titleText)} cleared`,
                      })
                    : t({
                          ko: `${game.stageIndex + 1}라운드 통과`,
                          en: `Round ${game.stageIndex + 1} cleared`,
                      }),
            ),
        );
        overlayTitle(o, t({ ko: '증강 선택', en: 'Choose an augment' }));
        if (guideActive)
            o.append(
                message(
                    'p',
                    t({
                        ko: '하나를 골라 이번 도전에서 강해지세요.',
                        en: 'Choose one to power up for this run.',
                    }),
                ),
            );
        for (const option of game.choices) {
            const card = button(
                '',
                () => {
                    if (game.chooseAugment(option.id)) {
                        overlayKey = '';
                        loop.resetTiming();
                        update();
                    }
                },
                'augment',
            );
            card.append(
                message('strong', t(option.nameText)),
                message('span', t(option.descriptionText)),
            );
            const synergy = augmentSynergy(option.id, game.augments);
            if (synergy)
                card.append(
                    message(
                        'small',
                        t({ ko: '조합 · ', en: 'Synergy · ' }) + t(synergy),
                        'augment-synergy',
                    ),
                );
            else if (guideActive && option.id === 'dash-double')
                card.append(
                    message(
                        'small',
                        t({
                            ko: '추천 · 대시와 투구를 연결해요.',
                            en: 'Recommended · Combine dashes and rolls.',
                        }),
                        'augment-synergy',
                    ),
                );
            o.append(card);
        }
        o.append(
            message(
                'p',
                t({ ko: '선택하면 체력 1칸 회복', en: 'Choosing restores one health bar.' }),
            ),
        );
    }
    function renderResult(o) {
        const unlockNotices = persistRun();
        overlayTitle(
            o,
            game.phase === 'won'
                ? t({ ko: '완주!', en: 'Cleared!' })
                : game.endless
                  ? t({ ko: '무한 라운드 종료', en: 'Endless run ended' })
                  : t({ ko: '도전 종료', en: 'Run over' }),
        );
        const mins = Math.floor(game.elapsed / 60),
            secs = Math.floor(game.elapsed % 60);
        const progress = game.expedition
            ? t({
                  ko: `${game.stageClears}/${game.expedition.roomCount} 구역`,
                  en: `${game.stageClears}/${game.expedition.roomCount} areas`,
              })
            : t({
                  ko: `${game.stageIndex + 1}/${STAGES.length} 라운드`,
                  en: `${game.stageIndex + 1}/${STAGES.length} rounds`,
              });
        o.append(
            message(
                'p',
                t({
                    ko: `${progress} · ${mins}분 ${secs}초\n핀 ${game.stats.kills}개 · 최고 ${game.scoring.best}콤보 · 스트라이크 ${game.scoring.strikes}회`,
                    en: `${progress} · ${mins}m ${secs}s\nPins ${game.stats.kills} · Best combo ${game.scoring.best} · Strikes ${game.scoring.strikes}`,
                }),
            ),
        );
        if (personalBests.length)
            o.append(
                message(
                    'p',
                    t({ ko: '새로운 개인 기록! ', en: 'New personal best! ' }) +
                        personalBests.join(' · '),
                    'unlock-notice',
                ),
            );
        if (game.phase !== 'won')
            o.append(
                message(
                    'small',
                    game.stats.shots === 0
                        ? t({
                              ko: '다음 도전에서는 핀을 향해 공부터 굴려 보세요.',
                              en: 'Next time, try rolling toward the pins first.',
                          })
                        : game.stats.pickups === 0
                          ? t({
                                ko: '다음 도전에서는 굴린 공을 다시 주워 보세요.',
                                en: 'Next time, try recovering the balls you rolled.',
                            })
                          : t({
                                ko: '다시 도전해 더 많은 핀을 한 번에 쓰러뜨려 보세요.',
                                en: 'Try again and knock down more pins with one roll.',
                            }),
                ),
            );
        if (unlockNotices.length) {
            const unlock = message('p', unlockNotices.join(' '), 'unlock-notice');
            unlock.setAttribute('role', 'status');
            o.append(unlock);
        }
        if (saveFailed)
            o.append(
                message(
                    'p',
                    t({
                        ko: '이 브라우저에 기록을 저장하지 못했어요.',
                        en: 'Could not save records in this browser.',
                    }),
                ),
            );
        if (game.phase === 'won' && !game.expedition)
            o.append(
                button(
                    t({ ko: '무한 라운드', en: 'Endless' }),
                    () => {
                        if (game.continueEndless()) {
                            overlayKey = '';
                            loop.resetTiming();
                            movement.reset();
                            input.cancel();
                            update();
                        }
                    },
                    'primary',
                ),
            );
        const route = routeDefinition(game.route);
        const canRetry = isRouteUnlocked(route, profile.unlocks);
        if (canRetry) {
            o.append(
                button(
                    t({ ko: '다시 굴리기', en: 'Roll again' }),
                    () => startRun(game.route),
                    game.phase === 'won' && !game.expedition ? '' : 'primary',
                ),
            );
        } else {
            o.append(message('p', t(route.lockedRetryText)));
        }
        o.append(button(t({ ko: '맵 선택', en: 'Maps' }), leaveRun, canRetry ? '' : 'primary'));
    }
    function showOverlay() {
        const key =
            game.phase === 'choice'
                ? `choice:${game.stageIndex}`
                : game.phase === 'won' || (game.phase === 'lost' && !game.defeatAnimating)
                  ? game.phase
                  : 'none';
        if (key === overlayKey) return;
        overlayKey = key;
        const o = $('overlay');
        o.replaceChildren();
        o.hidden = key === 'none';
        o.classList.toggle('result-overlay', !o.hidden && game.phase !== 'choice');
        if (game.phase === 'choice') renderAugments(o);
        else if (!o.hidden) {
            const panel = message('div', '', 'popup-actions result-panel');
            renderResult(panel);
            o.append(panel);
        }
        if (!showcaseDemo && !o.hidden && !menuPage)
            o.querySelector('button')?.focus({ preventScroll: true });
    }
    function setText(el, value) {
        const next = String(value);
        if (el.textContent !== next) el.textContent = next;
    }
    function clearDuelOverlay() {
        const overlay = $('overlay');
        overlay.hidden = true;
        overlay.classList.remove('result-overlay');
        overlay.replaceChildren();
        canvas.inert = false;
        gameControls.inert = false;
        overlayKey = '';
    }
    function enterDuel() {
        guideActive = false;
        renderGuide(null);
        const match = duel.match;
        clearInput();
        clearDuelOverlay();
        campaignKeys = { angle: input.keyAngle, power: input.keyPower };
        input.keyAngle = -Math.PI / 2;
        input.keyPower = 0.7;
        gameScreen.dataset.mode = match.practice ? 'practice' : 'duel';
        gameScreen.dataset.side = String(match.side);
        health.hidden = true;
        $('augment-status').hidden = true;
        localScore.box.hidden = false;
        opponentScore.box.hidden = false;
        const opponentLabel = match.practice ? 'AI' : t({ ko: '상대', en: 'Opponent' });
        setText($('opponent-score-label'), opponentLabel);
        opponentScore.progress.setAttribute(
            'aria-label',
            t({ ko: `${opponentLabel} 처치 점수`, en: `${opponentLabel} score` }),
        );
        setText(
            $('opponent-court-label'),
            t({ ko: `${opponentLabel} 코트`, en: `${opponentLabel} court` }),
        );
        opponentCanvas.setAttribute(
            'aria-label',
            t({ ko: `${opponentLabel} 코트`, en: `${opponentLabel} court` }),
        );
        opponentCourt.hidden = false;
        menuButton.hidden = false;
        setScreen('game');
        canvas.focus({ preventScroll: true });
    }
    function leaveDuel() {
        clearInput();
        clearDuelOverlay();
        input.keyAngle = campaignKeys.angle;
        input.keyPower = campaignKeys.power;
        campaignKeys = undefined;
        delete gameScreen.dataset.mode;
        delete gameScreen.dataset.side;
        delete gameScreen.dataset.tick;
        delete gameScreen.dataset.confirmedTick;
        health.hidden = false;
        localScore.box.hidden = true;
        opponentScore.box.hidden = true;
        opponentCourt.hidden = true;
        for (const transfer of [incomingTransfer, outgoingTransfer]) {
            transfer.hidden = true;
            delete transfer.dataset.phase;
            setText(transfer, '');
        }
        showMenu(null);
        setScreen('maps');
    }
    function showDuelResult(value) {
        const match = duel.match;
        if (menuPage) showMenu(null);
        renderDuelFrame();
        menuButton.hidden = true;
        canvas.inert = true;
        gameControls.inert = true;
        const overlay = $('overlay');
        const panel = message('div', '', 'popup-actions result-panel');
        const title =
            value === 'draw'
                ? t({ ko: '무승부', en: 'Draw' })
                : value === match.side
                  ? t({ ko: '승리!', en: 'Victory!' })
                  : t({ ko: '패배', en: 'Defeat' });
        overlayTitle(panel, title);
        panel.append(
            message(
                'p',
                t({
                    ko: `나 ${match.game.players[match.side].score}점 · 상대 ${match.game.players[1 - match.side].score}점`,
                    en: `You ${match.game.players[match.side].score} · Opponent ${match.game.players[1 - match.side].score}`,
                }),
            ),
        );
        const back = button(
            match.practice
                ? t({ ko: '다시 연습하기', en: 'Practice again' })
                : t({ ko: '새 대전 준비', en: 'New duel' }),
            duel.retry,
            'primary',
        );
        panel.append(back, button(t({ ko: '대전 선택', en: 'Duel modes' }), duel.exit));
        overlay.replaceChildren(panel);
        overlay.classList.add('result-overlay');
        overlay.hidden = false;
        back.focus({ preventScroll: true });
    }
    function renderDuelFrame() {
        const match = duel.match;
        const { game: matchGame, side, finished, practice, status, confirmedTick } = match;
        const local = matchPlayer(match);
        const remote = matchGame.players[1 - side];
        const ready = local.balls.filter((ball) => ball.ready).length;
        if ((!canPlay() || !duckAimOpen(local.boss)) && (aim || input.id !== null)) input.cancel();
        movement.refresh();
        setText(
            $('round'),
            practice
                ? match.difficulty === 'beginner'
                    ? t({ ko: 'AI 입문', en: 'AI Beginner' })
                    : t({ ko: 'AI 일반', en: 'AI Standard' })
                : t({ ko: '1대1 대전', en: '1v1 Duel' }),
        );
        setText(
            $('objective'),
            status ||
                t({
                    ko: `다음 전송 ${local.score % DUEL_SPECIAL_KILLS}/${DUEL_SPECIAL_KILLS}`,
                    en: `Next send ${local.score % DUEL_SPECIAL_KILLS}/${DUEL_SPECIAL_KILLS}`,
                }),
        );
        localScore.update(local.score);
        opponentScore.update(remote.score);
        updateControls({ ready, nextBallType: ready ? local.selectedType : null }, local);
        renderDuel(ctx, matchGame, side, aim ? { ...aim, detached: true } : null);
        renderDuel(opponentContext, matchGame, side, null, 1 - side);
        updateDuelTransfer(matchGame, side, confirmedTick);
        paintThrowPad(local, ready, !finished && (!match.connected || Boolean(menuPage)));
        gameScreen.dataset.tick = String(matchGame.tick);
        gameScreen.dataset.confirmedTick = String(confirmedTick);
    }
    function updateDuelTransfer(match, side, confirmedTick) {
        const { awarded, lastBonus } = match.pinState;
        const show = (element, fromSide, receiving) => {
            const arrival = lastBonus[1 - fromSide];
            const confirming = arrival && arrival.tick - 1 > confirmedTick;
            const pending =
                Math.floor(match.players[fromSide].score / DUEL_SPECIAL_KILLS) -
                awarded[fromSide] +
                (confirming ? arrival.count : 0);
            const arrived =
                arrival &&
                !confirming &&
                (match.tick - arrival.tick) * STEP_SECONDS * 1000 < TRANSFER_NOTICE_MS;
            element.hidden = match.result !== null || (!arrived && pending <= 0);
            if (element.hidden) return;
            const phase = arrived ? 'arrived' : 'queued';
            if (element.dataset.phase !== phase) element.dataset.phase = phase;
            const label = arrived
                ? receiving
                    ? t({ ko: '특수 핀 도착', en: 'Special pins arrived' })
                    : t({ ko: '전송 완료', en: 'Sent' })
                : receiving
                  ? t({ ko: '들어올 특수 핀', en: 'Incoming special pins' })
                  : t({ ko: '보낼 특수 핀', en: 'Outgoing special pins' });
            setText(element, `${label} +${arrived ? arrival.count : pending}`);
        };
        show(incomingTransfer, 1 - side, true);
        show(outgoingTransfer, side, false);
    }
    function updateRound(s) {
        const trail = game.expedition;
        setText(
            $('round'),
            trail
                ? t(trail.room.titleText)
                : s.endless
                  ? t({ ko: '무한 라운드', en: 'Endless' })
                  : t({
                        ko: `${s.stage}/${STAGES.length} 라운드`,
                        en: `${s.stage}/${STAGES.length} rounds`,
                    }),
        );
        const needs = [];
        if (trail && s.phase === 'playing') {
            if (game.openingGuide)
                needs.push(t({ ko: '첫 투구 준비', en: 'Ready for your first roll' }));
            else if (trail.phase === 'gates')
                needs.push(t({ ko: '다음 길로 대시', en: 'Dash through an open gate' }));
            else if (trail.packetsSent < trail.packetTarget)
                needs.push(t({ ko: '핀 진입 중', en: 'Pins incoming' }));
            else if (s.alive > 0)
                needs.push(t({ ko: `남은 핀 ${s.alive}개`, en: `${s.alive} pins left` }));
        } else if (!trail && !s.endless && s.phase === 'playing') {
            const seconds = Math.ceil(Math.max(0, s.stageMin - game.stageTime));
            if (seconds > 0) needs.push(t({ ko: `남은 ${seconds}초`, en: `${seconds}s left` }));
            if (s.stageKills < s.stageKillTarget)
                needs.push(
                    t({
                        ko: `핀 ${s.stageKills}/${s.stageKillTarget}`,
                        en: `Pins ${s.stageKills}/${s.stageKillTarget}`,
                    }),
                );
            if (s.stageBossPending || (s.stageBossId && !s.stageBossDefeated))
                needs.push(t({ ko: '보스 핀', en: 'Boss pin' }));
        }
        setText($('objective'), needs.join(' · '));
        const augmentStatus = $('augment-status');
        augmentStatus.hidden = !s.augmentationStatus || s.phase !== 'playing';
        if (!augmentStatus.hidden) setText(augmentStatus, t(s.augmentationText));
        updateHealth(s.hp);
    }
    function updateControls(s, player) {
        const type = s.nextBallType ?? (s.ready > 0 ? displayedShot : null);
        if (type !== displayedShot) {
            displayedShot = type;
            const [name, trait] = SHOT_LABELS[type] ?? ['', ''];
            $('shot-orb').hidden = !name;
            $('shot-orb').className = 'orb' + (name ? ' ' + type : '');
            setText($('shot-kind'), name);
            setText($('shot-trait'), trait);
        }
        const picked = player.lastPickup && player.time - player.lastPickup.time < 1.1;
        setText($('ammo-count'), `${s.ready}/${player.balls.length}`);
        $('ammo').classList.toggle('picked', !!picked);
        const inactive = !canPlay(),
            landing = !duckAimOpen(player.boss);
        $('move-stick').classList.toggle('armed', !!movement.dashArmed);
        $('move-stick').classList.toggle('dashing', player.boss.dashRemaining > 0);
        $('move-stick').setAttribute('aria-disabled', String(inactive));
        const {
            dashCharges: charges,
            dashCapacity: capacity,
            dashRechargeProgress: progress,
        } = player;
        $('dash-charges').setAttribute(
            'aria-label',
            t({
                ko: `대시 ${charges}/${capacity}회 준비`,
                en: `Dash charges ${charges}/${capacity}`,
            }),
        );
        for (let i = 0; i < capacity; i++) {
            const chip = $('dash-charge-' + i),
                full = i < charges;
            chip.classList.toggle('full', full);
            chip.classList.toggle('charging', i === charges && charges < capacity);
            chip.style.setProperty(
                '--charge-fill',
                `${(full ? 1 : i === charges ? progress : 0) * 100}%`,
            );
        }
        const delivering = !!player.boss.delivery;
        throwPad.setAttribute(
            'aria-disabled',
            String(inactive || delivering || landing || s.ready === 0),
        );
        throwPad.setAttribute(
            'aria-label',
            inactive
                ? t({ ko: '오른쪽 굴리기 영역', en: 'Right roll pad' })
                : landing
                  ? t({ ko: '착지 후 굴리기', en: 'Roll after landing' })
                  : delivering
                    ? t({ ko: '굴리는 중', en: 'Rolling' })
                    : s.ready === 0
                      ? t({ ko: '공 회수 대기', en: 'Recover a ball' })
                      : aim
                        ? t({ ko: '조준 중. 놓으면 굴리기', en: 'Aiming. Release to roll' })
                        : t({
                              ko: '오른쪽 굴리기. 보낼 방향으로 밀고 놓으세요. 끝을 휘면 훅.',
                              en: 'Right roll pad. Swipe toward your target and release. Bend the end for a hook.',
                          }),
        );
    }
    function update(fromFrame = false) {
        if (duel?.match) {
            renderDuelFrame();
            return;
        }
        movement.refresh();
        const summary = $('summary');
        if (!game) {
            renderGuide(null);
            delete summary.dataset.state;
            delete summary.dataset.inputMetrics;
            publishProfile();
            return;
        }
        if ((game.phase !== 'playing' || !duckAimOpen(game.boss)) && (aim || input.id !== null))
            input.cancel();
        // Keep the full snapshot contract for QA, but the per-frame HUD only reads what it draws.
        const s = campaignHUD(game);
        updateRound(s);
        renderGuide(s);
        updateControls(s, game);
        menuButton.hidden = s.phase === 'won' || s.phase === 'lost';
        showOverlay();
        if (
            sampleDiagnostics.shouldSample(performance.now(), s.phase, !fromFrame || showcaseDemo)
        ) {
            summary.dataset.state = JSON.stringify(game.snapshot());
            summary.dataset.inputMetrics = JSON.stringify(inputMetrics);
        }
        publishProfile();
    }
    function repeatHeldDash() {
        const b = game.boss;
        // Finish each burst and don't let a held direction cancel an in-progress throw.
        if (
            game.dashCharges > 0 &&
            !(b.dashRemaining > 0) &&
            !b.aiming &&
            !b.delivery &&
            input.id === null &&
            duckDashOpen(b)
        )
            movement.repeatDash();
    }
    const tickAdvanced = { status: 'advanced' };
    const noInputPacket = new Uint8Array(0);
    const loop = createLoop({
        session: {
            profile: {
                tickRate: TICK_RATE_HZ * stepRate,
                maxCatchupSteps: Math.max(MAX_FRAME_STEPS, Math.ceil(stepRate * MAX_FRAME_STEPS)),
            },
            pace: 1,
            poll() {},
            releaseInput: clearInput,
            advance() {
                if (game.phase === 'playing') {
                    beforeStep?.(game);
                    repeatHeldDash();
                    game.step(STEP_SECONDS);
                } else {
                    game.stepDefeat(STEP_SECONDS / stepRate);
                }
                return tickAdvanced;
            },
        },
        getInput: () => noInputPacket,
        canAdvance: () =>
            !showcaseOpen && !menuPage && (game?.phase === 'playing' || game?.defeatAnimating),
        beforeFrame() {
            frameNumber++;
            movement.refresh();
        },
        render: renderFrame,
    });
    function renderFrame() {
        for (const m of inputMetrics) {
            if (
                !m.cancelled &&
                m.firstMovementMs === null &&
                Math.hypot(game.boss.x - m.x, game.boss.y - m.y) > 0.001
            ) {
                m.firstMovementMs = performance.now() - m.requestAt;
                m.firstMovementFrames = frameNumber - m.frame;
            }
        }
        render(ctx, game, aim ? { ...aim, detached: true } : null);
        if (showcaseDemo) {
            update(true);
            return;
        }
        paintThrowPad(game, game.balls.filter((b) => b.ready).length);
        update(true);
    }
    function paintThrowPad(player, ready, paused = false) {
        const box = throwPad.getBoundingClientRect(),
            pw = Math.max(1, Math.round(box.width * 2)),
            ph = Math.max(1, Math.round(box.height * 2));
        if (throwPad.width !== pw || throwPad.height !== ph) {
            throwPad.width = pw;
            throwPad.height = ph;
        }
        renderThrowPad(throwCtx, aim, {
            width: pw,
            height: ph,
            available: Boolean(canPlay()),
            paused,
            airborne: !duckAimOpen(player.boss),
            doubleArmed: player.doubleArmed,
            delivering: player.boss.delivery?.phase,
            ready,
            keyboard: !!aim && input.id === null,
        });
    }
    update();
    return {
        audioReady: audio?.ready,
        snapshot: () => game?.snapshot() ?? null,
        showcase: showcaseDemo
            ? {
                  start: startRun,
                  game: () => game,
                  frame(timestamp) {
                      if (game) loop.frame(timestamp);
                  },
              }
            : null,
    };
}
