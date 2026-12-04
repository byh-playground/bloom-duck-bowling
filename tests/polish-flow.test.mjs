import assert from 'node:assert/strict';
import test from 'node:test';
import { BowlingScore } from '../src/domain/scoring.mjs';
import { CampaignGame } from '../src/domain/campaign.mjs';
import { DuelGame } from '../src/domain/duel.mjs';
import { createDuelBot } from '../src/domain/duel-bot.mjs';
import { campaignHUD, createDiagnosticSampler } from '../src/app/campaign-hud.mjs';
import { augmentSynergy } from '../src/app/augment-guide.mjs';

test('combo audio is emitted only on threshold crossing and a strike only once', () => {
    const effects = [];
    const sounds = [];
    const scoring = new BowlingScore(effects, (...event) => sounds.push(event));
    const serial = scoring.begin(0);
    scoring.release(serial);
    const rack = {
        x: 100,
        y: 100,
        score: { size: 10, serial: null, direct: false, tainted: false, down: 0, awarded: false },
    };
    for (let i = 0; i < 10; i++) {
        const pin = { id: i, x: 100, y: 100, pinSlot: { rack } };
        scoring.damage(pin, serial, { direct: i === 0, defeated: true });
        scoring.damage(pin, serial);
    }
    assert.deepEqual(
        sounds.map(([event]) => event),
        ['combo', 'combo', 'strike'],
    );
    assert.equal(scoring.best, 10);
    assert.equal(scoring.strikes, 1);
});

test('lightweight HUD matches the public snapshot and diagnostics are sampled', () => {
    const game = new CampaignGame(42, { expedition: true, openingGuide: true });
    for (let frame = 0; frame < 90; frame++) {
        if (frame === 15) game.launch(game.balls.find((b) => b.held).id, 0, -1080, 0);
        game.step(1 / 60);
        const hud = campaignHUD(game);
        const snapshot = game.snapshot();
        for (const key of [
            'phase',
            'stageIndex',
            'stage',
            'hp',
            'alive',
            'ready',
            'nextBallType',
            'shots',
            'hits',
            'pickups',
            'dashStarts',
            'bowlerPhase',
            'augmentationStatus',
        ])
            assert.deepEqual(hud[key], snapshot[key], key);
        assert.equal(Boolean(hud.pinWarnings.length), Boolean(snapshot.pinWarnings.length));
        assert.equal(
            Boolean(hud.projectileWarnings.length),
            Boolean(snapshot.projectileWarnings.length),
        );
    }
    const sampler = createDiagnosticSampler();
    let count = 0;
    for (let frame = 0; frame < 60; frame++)
        count += Number(sampler.shouldSample(frame * (1000 / 60), 'playing'));
    assert.equal(count, 4);
    assert.equal(sampler.shouldSample(990, 'choice'), true);
    assert.equal(sampler.shouldSample(991, 'choice', true), true);
    sampler.reset();
    assert.equal(sampler.shouldSample(992, 'playing'), true);
});

test('beginner AI gives extra time before the first shot and uses the same duel game', () => {
    const game = new DuelGame(42);
    const standard = createDuelBot();
    const beginner = createDuelBot('beginner');
    const firstShots = [null, null];
    while (game.tick < 600 && firstShots.some((time) => time === null)) {
        const actions = [standard(game, 0), beginner(game, 1)];
        for (const [side, action] of actions.entries()) {
            if (action.shot && firstShots[side] === null) firstShots[side] = game.clock.nowMs;
        }
        game.step(actions);
    }
    assert.ok(firstShots.every(Number.isFinite));
    assert.ok(firstShots[1] > firstShots[0]);
    assert.equal(augmentSynergy('dash-double', []), '');
    assert.ok(augmentSynergy('dash-double', ['catch-charge']));
    assert.ok(augmentSynergy('catch-charge', ['dash-double']));
});
