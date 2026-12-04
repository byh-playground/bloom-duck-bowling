import { SWING_TIME } from './bowler.mjs';
import { duckAimOpen, duckDashOpen } from './duck-recoil.mjs';
import { BALL_TYPES } from './dynamics.mjs';
import { MANUAL } from './locomotion.mjs';
import { nextRandom } from './random.mjs';
import { reflectorIsActive, reflectorOverlaps } from './terrain.mjs';

const STANDARD = Object.freeze({
    reactionMs: 250,
    firstShotMs: 1250,
    shotIntervalMs: 2000,
    repositionMs: 1750,
    shotSpeed: 850,
    aimError: 40,
    defendDistance: 200,
});

export const PRACTICE_LEVELS = Object.freeze({
    beginner: Object.freeze({
        ...STANDARD,
        reactionMs: STANDARD.reactionMs * 2,
        firstShotMs: STANDARD.firstShotMs * 2,
        shotIntervalMs: STANDARD.shotIntervalMs * 1.5,
        repositionMs: STANDARD.repositionMs * 1.5,
        aimError: STANDARD.aimError * 2,
    }),
    standard: STANDARD,
});
const IDLE = Object.freeze({ moveX: 0, moveY: 0 });
const DASH_REACH = MANUAL.burstSpeed * MANUAL.burstDuration;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distanceTo = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function nearestPin(pins, court, duck) {
    let nearest = null;
    let distance = Infinity;
    for (const pin of pins) {
        if (pin.court !== court || pin.hp <= 0 || pin.z > 60) continue;
        const candidateDistance = distanceTo(duck, pin);
        if (candidateDistance >= distance) continue;
        nearest = pin;
        distance = candidateDistance;
    }
    return nearest;
}

function safeDash(player, targetX, targetY, danger) {
    const duck = player.boss;
    const bounds = player.duckBounds;
    let best = null;
    let bestScore = -Infinity;
    for (const offset of [0, -Math.PI / 4, Math.PI / 4, -Math.PI / 2, Math.PI / 2]) {
        const angle = Math.atan2(targetY - duck.y, targetX - duck.x) + offset;
        const moveX = Math.cos(angle);
        const moveY = Math.sin(angle);
        const end = {
            x: clamp(duck.x + moveX * DASH_REACH, bounds.minX, bounds.maxX),
            y: clamp(duck.y + moveY * DASH_REACH, bounds.minY, bounds.maxY),
            r: duck.r,
        };
        if (distanceTo(duck, end) < duck.r) continue;
        const middle = { x: (end.x + duck.x) / 2, y: (end.y + duck.y) / 2, r: duck.r };
        if (
            player.arena.reflectors.some(
                (rock) =>
                    reflectorIsActive(rock) &&
                    (reflectorOverlaps(end, rock) || reflectorOverlaps(middle, rock)),
            )
        )
            continue;
        const score =
            (danger ? distanceTo(end, danger) : 0) - distanceTo(end, { x: targetX, y: targetY });
        if (score > bestScore) {
            best = { moveX, moveY };
            bestScore = score;
        }
    }
    return best;
}

function aimedShot(player, target, aimError, config) {
    const duck = player.boss;
    const speed = config.shotSpeed * BALL_TYPES[player.selectedType].speed;
    const lead = SWING_TIME + distanceTo(duck, target) / speed;
    const x = target.x + (target.moveVx ?? target.vx ?? 0) * lead * 0.5 + aimError;
    const y = target.y + (target.moveVy ?? target.vy ?? 0) * lead * 0.5;
    const angle = Math.atan2(y - duck.y, x - duck.x);
    return {
        ...IDLE,
        shot: {
            vx: Math.cos(angle) * config.shotSpeed,
            vy: Math.sin(angle) * config.shotSpeed,
            spin: 0,
        },
    };
}

// Practice shares the player's action interface. Decision timers and shot error stay in the input
// producer, so neither the arena rules nor the online game's rollback snapshots need a bot state.
export function createDuelBot(difficulty = 'standard') {
    const config = PRACTICE_LEVELS[difficulty] ?? STANDARD;
    let nextDecisionMs = 0;
    let nextShotMs = config.firstShotMs;
    let nextRepositionMs = 0;
    let randomSeed;

    return (game, side) => {
        const player = game.players[side];
        const duck = player.boss;
        const nowMs = game.clock.nowMs;
        if (nowMs < nextDecisionMs || duck.hp <= 0 || duck.delivery || duck.dashRemaining > 0)
            return IDLE;
        nextDecisionMs = nowMs + config.reactionMs;

        const targetPin = nearestPin(game.pins, side, duck);
        const canDash = player.dashCharges > 0 && duckDashOpen(duck);
        const canShoot = duckAimOpen(duck) && player.balls.some((ball) => ball.ready && ball.held);
        if (canShoot && targetPin && nowMs >= nextShotMs) {
            const draw = nextRandom(randomSeed ?? game.seed ^ side);
            randomSeed = draw.seed;
            nextShotMs = nowMs + config.shotIntervalMs;
            return aimedShot(player, targetPin, (draw.value - 0.5) * config.aimError, config);
        }

        if (canDash && nowMs >= nextRepositionMs) {
            nextRepositionMs = nowMs + config.repositionMs;
            if (targetPin && !canShoot && distanceTo(duck, targetPin) < config.defendDistance) {
                const escape = safeDash(
                    player,
                    duck.x + (duck.x - targetPin.x),
                    duck.y + (duck.y - targetPin.y),
                    targetPin,
                );
                if (escape) return escape;
            }
            const bounds = player.duckBounds;
            const targetY = (bounds.minY + bounds.maxY) / 2;
            const targetX = clamp(targetPin?.x ?? player.arena.centerX, bounds.minX, bounds.maxX);
            if (distanceTo(duck, { x: targetX, y: targetY }) > DASH_REACH * 0.75)
                return safeDash(player, targetX, targetY) ?? IDLE;
        }

        return IDLE;
    };
}
