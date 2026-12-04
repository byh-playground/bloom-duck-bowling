import assert from 'node:assert/strict';
import test from 'node:test';
import { firstRunHint } from '../src/app/first-run.mjs';
import { defaultProfile, loadProfile, recordRun, saveProfile } from '../src/app/progression.mjs';
import { CampaignGame } from '../src/domain/campaign.mjs';

test('first-run hints follow successful actions and never require a fixed order', () => {
    const state = { phase: 'playing', stageIndex: 0, shots: 0, ready: 3 };
    assert.equal(firstRunHint(state).target, 'throw');
    Object.assign(state, { shots: 1, hits: 0 });
    assert.equal(firstRunHint(state).target, 'throw');
    Object.assign(state, { hits: 1, dashStarts: 0 });
    assert.equal(firstRunHint(state).target, 'move');
    Object.assign(state, { dashStarts: 1, pickups: 0 });
    assert.equal(firstRunHint(state).target, 'move');
    Object.assign(state, { pickups: 1 });
    assert.equal(firstRunHint(state).target, '');
    Object.assign(state, { ready: 0 });
    assert.equal(firstRunHint(state).target, 'move');
    state.expedition = { phase: 'gates' };
    assert.equal(firstRunHint(state).target, 'move');
    state.stageIndex = 1;
    assert.equal(firstRunHint(state), null);
    assert.equal(firstRunHint({ phase: 'choice', stageIndex: 0 }).target, '');
    assert.equal(
        firstRunHint({ phase: 'playing', stageIndex: 0, bowlerPhase: 'swing' }).target,
        '',
    );
    assert.equal(
        firstRunHint({ phase: 'playing', stageIndex: 0, shots: 1, pinWarnings: [{}] }).target,
        'move',
    );
});

test('failed attempts retain the first-run guide and existing records stay compatible', () => {
    let raw = null;
    const storage = {
        getItem: () => raw,
        setItem: (_key, value) => {
            raw = value;
        },
    };
    assert.equal(loadProfile(storage).introComplete, false);
    const attempted = recordRun(defaultProfile(), { stage: 1 });
    assert.equal(attempted.introComplete, false);
    assert.equal(saveProfile(storage, { ...attempted, introComplete: true }), true);
    assert.equal(loadProfile(storage).introComplete, true);
    raw = JSON.stringify({ version: 1, runs: 5, wins: 1, bestStage: 5 });
    const old = loadProfile(storage);
    assert.equal(old.introComplete, true);
    assert.equal(old.runs, 5);
    assert.ok(old.unlocks.includes('storm'));
});

test('opening pins wait for an actual release; skipping restores ordinary pressure', () => {
    const game = new CampaignGame(42, { expedition: true, openingGuide: true });
    const opening = game.enemies.map(({ id, x, y }) => ({ id, x, y }));
    for (let i = 0; i < 600; i++) game.step(1 / 60);
    assert.equal(game.elapsed, 0);
    assert.equal(game.boss.hp, game.boss.maxHp);
    assert.deepEqual(
        game.enemies.map(({ id, x, y }) => ({ id, x, y })),
        opening,
    );
    assert.equal(game.launch(-1, 0, -1080, 0), false);
    assert.equal(game.openingGuide, true);
    const ball = game.balls.find((candidate) => candidate.held && candidate.ready);
    assert.equal(game.launch(ball.id, 0, -1080, 0), true);
    for (let i = 0; i < 120; i++) game.step(1 / 60);
    assert.equal(game.stats.shots, 1);
    assert.equal(game.openingGuide, false);
    assert.ok(game.elapsed > 0);

    const skipped = new CampaignGame(42, { expedition: true, openingGuide: true });
    skipped.openingGuide = false;
    skipped.step(1 / 60);
    assert.ok(skipped.elapsed > 0);
    const regular = new CampaignGame(42, { expedition: true });
    regular.step(1 / 60);
    assert.deepEqual(skipped.snapshot(), regular.snapshot());
});

test('map records are independent, monotonic, and keep the fastest valid clear', () => {
    const result = {
        route: 'grove',
        stage: 5,
        total: 5,
        won: true,
        cleared: 5,
        kills: 20,
        combo: 8,
        strikes: 1,
        elapsedMs: 120000,
    };
    let profile = recordRun(defaultProfile(), result);
    profile = recordRun(profile, { ...result, kills: 10, combo: 3, elapsedMs: 180000 });
    profile = recordRun(profile, { ...result, route: 'storm', won: false, cleared: 1 });
    assert.equal(profile.mapRecords.grove.runs, 2);
    assert.equal(profile.mapRecords.grove.bestKills, 20);
    assert.equal(profile.mapRecords.grove.bestCombo, 8);
    assert.equal(profile.mapRecords.grove.bestWinMs, 120000);
    assert.equal(profile.mapRecords.storm.bestCleared, 1);
    assert.equal(profile.mapRecords.storm.bestWinMs, 0);
});
