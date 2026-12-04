// The guide reads completed gameplay actions, never raw button presses or timers.
const HINTS = Object.freeze({
    throw: { target: 'throw', text: '핀을 향해 공을 굴려 보세요. 오른쪽 패드를 위로 밀고 놓아요. (방향키 · Enter)' },
    aim: { target: 'throw', text: '가운데 핀을 노려 다시 굴려 보세요.' },
    dash: { target: 'move', text: '왼쪽 패드를 밀거나 WASD로 대시해 보세요.' },
    pickup: { target: 'move', text: '바닥에 멈춘 공 가까이 대시하면 다시 주울 수 있어요.' },
    fight: { target: '', text: '핀을 모두 쓰러뜨리세요. 투구 끝을 휘면 훅이 돼요.' },
    gate: { target: 'move', text: '증강을 얻었어요! 열린 길로 대시해 다음 구역에 가세요.' },
});

export function firstRunHint(state) {
    if (!state || state.phase !== 'playing' || state.stageIndex !== 0) return null;
    if (state.expedition?.phase === 'gates') return HINTS.gate;
    if (!state.shots) return HINTS.throw;
    if (!state.ready) return HINTS.pickup;
    if (!state.hits) return state.bowlerPhase === 'follow' ? null : HINTS.aim;
    if (!state.dashStarts) return HINTS.dash;
    if (!state.pickups) return HINTS.pickup;
    return HINTS.fight;
}
