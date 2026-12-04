import { mapUnlocksForStage, MAX_RECORD_STAGE, ROUTES } from '../domain/arena.mjs';

// Only this game's versioned record is touched. Unlocks add choices, never permanent power.
export const PROFILE_KEY = 'physics-boss-lab:bowling:profile:v1';
export function defaultProfile() {
    return {
        version: 1,
        runs: 0,
        wins: 0,
        bestStage: 0,
        unlocks: [],
        introComplete: false,
        muted: false,
        mapRecords: {},
    };
}
const integer = (n, max = 1000000) => (Number.isSafeInteger(n) && n >= 0 ? Math.min(n, max) : 0);
function mapRecord(value, maxStage) {
    const v = value && typeof value === 'object' ? value : {};
    const runs = integer(v.runs);
    const wins = Math.min(runs, integer(v.wins));
    return {
        runs,
        wins,
        bestCleared: integer(v.bestCleared, maxStage),
        bestKills: integer(v.bestKills),
        bestCombo: integer(v.bestCombo),
        bestStrikes: integer(v.bestStrikes),
        bestWinMs: wins ? integer(v.bestWinMs, 86400000) : 0,
    };
}

function validated(value) {
    if (!value || typeof value !== 'object' || value.version !== 1) return defaultProfile();
    const runs = integer(value.runs),
        wins = Math.min(runs, integer(value.wins)),
        bestStage = integer(value.bestStage, MAX_RECORD_STAGE);
    const unlocks = [];
    if (bestStage >= 3) unlocks.push('spinner');
    unlocks.push(...mapUnlocksForStage(bestStage));
    // Existing players keep their familiar start; an explicit false survives failed attempts.
    const introComplete =
        value.introComplete === true || (value.introComplete === undefined && runs > 0);
    const mapRecords = Object.fromEntries(
        ROUTES.filter(({ id }) => Object.hasOwn(value.mapRecords ?? {}, id)).map(
            ({ id, trail }) => [id, mapRecord(value.mapRecords[id], trail.length)],
        ),
    );
    return {
        version: 1,
        runs,
        wins,
        bestStage,
        unlocks,
        introComplete,
        muted: value.muted === true,
        mapRecords,
    };
}
export function loadProfile(storage) {
    try {
        return validated(JSON.parse(storage?.getItem(PROFILE_KEY) || 'null'));
    } catch {
        return defaultProfile();
    }
}
export function saveProfile(storage, profile) {
    try {
        if (!storage || typeof storage.setItem !== 'function') return false;
        storage.setItem(PROFILE_KEY, JSON.stringify(validated(profile)));
        return true;
    } catch {
        return false;
    }
}
// `stage` is the highest reached room, including the room in which a run ended.
export function recordRun(
    profile,
    {
        stage = 0,
        won = false,
        total = 8,
        route,
        cleared = 0,
        kills = 0,
        combo = 0,
        strikes = 0,
        elapsedMs = 0,
    } = {},
) {
    const p = validated(profile);
    const definition = ROUTES.find(({ id }) => id === route);
    if (definition) {
        const previous = mapRecord(p.mapRecords[route], definition.trail.length);
        const winMs = won === true ? integer(elapsedMs, 86400000) : 0;
        p.mapRecords[route] = {
            runs: previous.runs + 1,
            wins: previous.wins + (won === true ? 1 : 0),
            bestCleared: Math.max(previous.bestCleared, integer(cleared, definition.trail.length)),
            bestKills: Math.max(previous.bestKills, integer(kills)),
            bestCombo: Math.max(previous.bestCombo, integer(combo)),
            bestStrikes: Math.max(previous.bestStrikes, integer(strikes)),
            bestWinMs: winMs ? Math.min(previous.bestWinMs || winMs, winMs) : previous.bestWinMs,
        };
    }
    return validated({
        ...p,
        runs: Math.min(1000000, p.runs + 1),
        wins: p.wins + (won === true ? 1 : 0),
        bestStage: Math.max(
            p.bestStage,
            won === true ? integer(total, MAX_RECORD_STAGE) : integer(stage, MAX_RECORD_STAGE),
        ),
    });
}
export function resetProfile(storage) {
    try {
        if (!storage || typeof storage.removeItem !== 'function') return false;
        storage.removeItem(PROFILE_KEY);
        return true;
    } catch {
        return false;
    }
}
