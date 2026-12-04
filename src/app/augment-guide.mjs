// Only combinations already supported by the actual augmentation effects are suggested.
const LINKS = Object.freeze([
    {
        pair: ['dash-double', 'catch-charge'],
        text: {
            ko: '회수로 대시를 채워 더블샷을 자주 발동',
            en: 'Recover balls to recharge dashes for frequent double shots.',
        },
    },
    {
        pair: ['dash-double', 'dash-recall'],
        text: {
            ko: '대시로 공을 가져오고 다음 투구를 두 배로',
            en: 'Recall balls with a dash and double your next roll.',
        },
    },
    {
        pair: ['dash-double', 'dash-shove'],
        text: {
            ko: '돌파 대시 직후 더블샷으로 연속 공격',
            en: 'Follow a breakthrough dash with a double shot.',
        },
    },
    {
        pair: ['dash-recall', 'catch-pulse'],
        text: {
            ko: '끌어온 공을 회수할 때 주변 핀을 밀기',
            en: 'Push nearby pins when you recover a recalled ball.',
        },
    },
    {
        pair: ['dash-recall', 'catch-charge'],
        text: {
            ko: '끌어온 공을 회수해 다음 대시 충전',
            en: 'Recover a recalled ball to charge your next dash.',
        },
    },
    {
        pair: ['pin-magnet', 'hook-kick'],
        text: {
            ko: '모인 핀을 훅 충돌로 연쇄 타격',
            en: 'Hook into clustered pins for chain hits.',
        },
    },
    {
        pair: ['ball-vault', 'second-roll'],
        text: {
            ko: '핀을 넘어가거나 재굴림으로 뒤쪽을 공략',
            en: 'Hop over pins or roll again to reach the back.',
        },
    },
]);
export function augmentSynergy(candidate, acquired = []) {
    return (
        LINKS.find(
            ({ pair }) =>
                pair.includes(candidate) &&
                pair.some((id) => id !== candidate && acquired.includes(id)),
        )?.text ?? ''
    );
}
