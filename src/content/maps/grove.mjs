export default {
    id: 'grove',
    label: { ko: '숲길', en: 'Forest Trail' },
    landscape: 'forest',
    card: {
        src: 'assets/grove-card.svg',
        description: { ko: '숲속 공터와 갈림길', en: 'Forest clearings and branching paths' },
    },
    arena: { left: -80, right: 680, top: 0, bottom: 1150 },
    home: { y: 895, ballY: 1055 },
    trail: [
        {
            title: { ko: '숲 입구', en: 'Forest Entrance' },
            decor: 'trailhead',
            packets: 2,
            stage: 0,
        },
        { title: { ko: '자작나무 길', en: 'Birch Path' }, decor: 'birches', packets: 2, stage: 1 },
        { title: { ko: '고사리 골짜기', en: 'Fern Hollow' }, decor: 'ferns', packets: 3, stage: 2 },
        {
            title: { ko: '묵은 숲의 문', en: 'Old Woods Gate' },
            decor: 'old-woods',
            packets: 3,
            stage: 3,
        },
        {
            title: { ko: '숲의 심장', en: 'Heart of the Forest' },
            decor: 'forest-heart',
            packets: 3,
            stage: 7,
        },
    ],
    widths: [700, 735, 715, 740],
    depths: [900, 830, 930, 875],
    pinKinds: {},
    rackEntrances: [
        { y: 425, nx: 0, ny: 1, lane: 'middle' },
        { offsetX: -240, y: 238, nx: 0.6, ny: 0.8, lane: 'left' },
        { offsetX: 240, y: 168, nx: -0.6, ny: 0.8, lane: 'right' },
    ],
};
