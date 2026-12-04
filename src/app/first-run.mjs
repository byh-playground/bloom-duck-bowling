// The guide reads completed gameplay actions, never raw button presses or timers.
const HINTS = Object.freeze({
    throw: { target: 'throw', text: '핀을 향해 공을 굴려 보세요. 오른쪽 패드를 위로 밀고 놓아요. (방향키 · Enter)' },
    aim: { target: 'throw', text: '가운데 핀을 노려 다시 굴려 보세요.' },
    observe: { target: '', text: '공이 굴러가며 핀을 맞히는 모습을 보세요.' },
    danger: { target: 'move', text: '바닥의 공격 경고 영역에서 대시로 벗어나세요.' },
    augment: { target: '', text: '증강을 하나 골라 이번 도전에서 강해지세요.' },
    dash: { target: 'move', text: '왼쪽 패드를 밀거나 WASD로 대시해 보세요.' },
    pickup: { target: 'move', text: '굴린 공 가까이 대시하면 다시 주울 수 있어요.' },
    fight: { target: '', text: '핀을 모두 쓰러뜨리세요. 투구 끝을 휘면 훅이 돼요.' },
    gate: { target: 'move', text: '증강을 얻었어요! 열린 길로 대시해 다음 구역에 가세요.' },
});

export function firstRunHint(state) {
    if (!state || state.stageIndex !== 0) return null;
    if (state.phase === 'choice') return HINTS.augment;
    if (state.phase !== 'playing') return null;
    if (state.expedition?.phase === 'gates') return HINTS.gate;
    if (state.shots && (state.pinWarnings?.length || state.projectileWarnings?.length))
        return HINTS.danger;
    if (state.bowlerPhase === 'swing' || state.bowlerPhase === 'follow') return HINTS.observe;
    if (!state.shots) return HINTS.throw;
    if (!state.ready) return HINTS.pickup;
    if (!state.hits) return HINTS.aim;
    if (!state.dashStarts) return HINTS.dash;
    if (!state.pickups) return HINTS.pickup;
    return HINTS.fight;
}
