export default {
    id: 'storm',
    label: { ko: '폭풍 길', en: 'Storm Trail' },
    landscape: 'storm',
    unlockAt: 5,
    unlockNotice: { ko: '폭풍 길이 열렸어요!', en: 'Storm Trail unlocked!' },
    lockedRetry: {
        ko: '숲길 5구역에 도달하면 폭풍 길이 다시 열려요.',
        en: 'Reach Forest Trail area 5 to unlock Storm Trail again.',
    },
    card: {
        src: 'assets/storm-card.svg',
        description: { ko: '비 내리는 좁은 협곡', en: 'A narrow, rain-soaked canyon' },
        locked: { ko: '숲길 5구역 도달 시 해금', en: 'Reach Forest Trail area 5' },
        colors: {
            imageBackground: '#243746',
            badgeBackground: '#d3dee3',
            badgeInk: '#304b5b',
            line: '#a1b4bd',
        },
    },
    arena: { left: 10, right: 590, top: -20, bottom: 1170, enclosedPins: true },
    home: { y: 920, ballY: 1080 },
    trail: [
        {
            title: { ko: '폭풍 협곡 입구', en: 'Storm Canyon Entrance' },
            decor: 'ravine',
            packets: 2,
            stage: 0,
            reflectors: [
                {
                    positions: [
                        { x: 145, y: 790 },
                        { x: 150, y: 870 },
                        { x: 431, y: 800 },
                        { x: 425, y: 866 },
                    ],
                    length: 110,
                    width: 52,
                    angleRad: Math.PI / 2,
                    height: 30,
                    respawnMs: 5000,
                },
            ],
        },
        {
            title: { ko: '빗물 굽이', en: 'Rainwater Bend' },
            decor: 'rainbend',
            packets: 2,
            stage: 1,
        },
        {
            title: { ko: '번개 골짜기', en: 'Lightning Valley' },
            decor: 'thunderpass',
            packets: 3,
            stage: 2,
        },
        { title: { ko: '폭풍의 문', en: 'Storm Gate' }, decor: 'storm-gate', packets: 3, stage: 3 },
        {
            title: { ko: '폭풍의 눈', en: 'Eye of the Storm' },
            decor: 'storm-eye',
            packets: 3,
            stage: 7,
        },
    ],
    widths: [525, 565, 540, 555],
    depths: [905, 855, 945, 885],
    pinKinds: { shield: 'bomb', bomb: 'shield' },
    rackEntrances: [
        { y: 440, nx: 0, ny: 1, lane: 'middle' },
        { offsetX: 165, y: 270, nx: -0.6, ny: 0.8, lane: 'right' },
        { offsetX: -165, y: 170, nx: 0.6, ny: 0.8, lane: 'left' },
    ],
};
