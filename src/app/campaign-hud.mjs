// Presentation-only view; the canonical simulation snapshot remains unchanged.
import { STAGE_MIN_KILLS } from '../domain/campaign.mjs';
const DOUBLE_READY = Object.freeze({
    ko: '더블샷 준비 · 다음 투구',
    en: 'Double shot ready · Next roll',
});
const DOUBLE_HINT = Object.freeze({
    ko: '대시하면 더블샷 준비',
    en: 'Dash to prepare a double shot',
});
export function campaignHUD(game) {
    const trail = game.expedition;
    const alive = game.enemies.filter((pin) => pin.hp > 0);
    const augmentationText = game.doubleArmed
        ? DOUBLE_READY
        : game.augments.includes('dash-double')
          ? DOUBLE_HINT
          : null;
    return {
        phase: game.phase,
        stageIndex: game.stageIndex,
        stage: game.stageIndex + 1,
        stageMin: trail ? 0 : game.stageMin,
        stageKills: game.stats.kills - game.stageStartKills,
        stageKillTarget: trail ? 0 : STAGE_MIN_KILLS,
        stageBossPending: Boolean(game.stageBossPending),
        stageBossId: game.stageBossId,
        stageBossDefeated: game.stageBossDefeated,
        endless: game.endless,
        expedition: trail,
        hp: game.boss.hp,
        alive: alive.length,
        ready: game.balls.filter((ball) => ball.ready).length,
        nextBallType: game.nextBallType,
        shots: game.stats.shots,
        hits: game.stats.hits,
        pickups: game.stats.pickups,
        dashStarts: game.dashStarts || 0,
        bowlerPhase: game.boss.delivery?.phase || (game.boss.aiming ? 'aim' : 'idle'),
        pinWarnings: alive.some((pin) => pin.pinBlast) ? [true] : [],
        projectileWarnings: alive.some((pin) => pin.projectileWarning) ? [true] : [],
        augmentationStatus: augmentationText?.ko ?? '',
        augmentationText,
    };
}

export function createDiagnosticSampler(intervalMs = 250) {
    let lastTime = -Infinity;
    let lastPhase;
    return {
        reset() {
            lastTime = -Infinity;
            lastPhase = undefined;
        },
        shouldSample(now, phase, force = false) {
            if (!force && phase === lastPhase && now - lastTime < intervalMs) return false;
            lastTime = now;
            lastPhase = phase;
            return true;
        },
    };
}
