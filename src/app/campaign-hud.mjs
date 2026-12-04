// Presentation-only view; the canonical simulation snapshot remains unchanged.
import { STAGE_MIN_KILLS } from '../domain/campaign.mjs';
export function campaignHUD(game) {
    const trail = game.expedition;
    const alive = game.enemies.filter((pin) => pin.hp > 0);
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
        augmentationStatus: game.doubleArmed
            ? '더블샷 준비 · 다음 투구'
            : game.augments.includes('dash-double')
              ? '대시하면 더블샷 준비'
              : '',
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
