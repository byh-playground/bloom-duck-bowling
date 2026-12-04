// Only combinations already supported by the actual augmentation effects are suggested.
const LINKS = Object.freeze([
    { pair: ['dash-double', 'catch-charge'], text: '회수로 대시를 채워 더블샷을 자주 발동' },
    { pair: ['dash-double', 'dash-recall'], text: '대시로 공을 가져오고 다음 투구를 두 배로' },
    { pair: ['dash-double', 'dash-shove'], text: '돌파 대시 직후 더블샷으로 연속 공격' },
    { pair: ['dash-recall', 'catch-pulse'], text: '끌어온 공을 회수할 때 주변 핀을 밀기' },
    { pair: ['dash-recall', 'catch-charge'], text: '끌어온 공을 회수해 다음 대시 충전' },
    { pair: ['pin-magnet', 'hook-kick'], text: '모인 핀을 훅 충돌로 연쇄 타격' },
    { pair: ['ball-vault', 'second-roll'], text: '핀을 넘어가거나 재굴림으로 뒤쪽을 공략' },
]);
export function augmentSynergy(candidate, acquired = []) {
    return LINKS.find(({ pair }) =>
        pair.includes(candidate) && pair.some((id) => id !== candidate && acquired.includes(id)),
    )?.text ?? '';
}
