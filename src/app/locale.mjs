import { createLocale } from '@bloom-gamekit/i18n';

let storage = null;
try {
    storage = globalThis.localStorage;
} catch {
    // Embedded games may not have access to browser storage.
}
const query = new URLSearchParams(location.search);
export const LOCALE = createLocale({
    locales: ['ko', 'en'],
    fallback: 'en',
    storageKey: 'bloom-duck-bowling:locale',
    isolated: query.get('showcaseDemo') === '1' || query.has('debug'),
    storage,
});
export const t = LOCALE.text;

const PAGE = LOCALE.messages({
    description: {
        ko: '오리로 대시하고, 공을 굴려 몰려오는 핀을 쓰러뜨리세요.',
        en: 'Dash as a duck and roll bowling balls to knock down incoming pins.',
    },
    title: { ko: '덕 볼링 (Duck Bowling)', en: 'Duck Bowling' },
    name: { ko: '덕 볼링', en: 'Duck Bowling' },
    loading: { ko: '게임을 불러오는 중…', en: 'Loading game…' },
    loadingProgress: { ko: '게임 로딩 진행률', en: 'Loading progress' },
    reload: { ko: '다시 불러오기', en: 'Reload' },
    version: { ko: '게임 버전', en: 'Game version' },
    play: { ko: '게임 시작', en: 'Play' },
    settings: { ko: '설정', en: 'Settings' },
    back: { ko: '돌아가기', en: 'Back' },
    modes: { ko: '게임 모드', en: 'Game modes' },
    campaign: { ko: '캠페인', en: 'Campaign' },
    duel: { ko: '1대1 대전', en: '1v1 Duel' },
    character: { ko: '캐릭터', en: 'Character' },
    duelRules: {
        ko: '내 코트에서 핀 300개를 먼저 쓰러뜨리면 승리! 6개마다 상대에게 특수 핀을 보내요. 공격에 맞으면 밀려나요.',
        en: 'Knock down 300 pins first to win! Every 6 pins sends a special pin to your opponent. Hits knock you back.',
    },
    friend: { ko: '친구와 대전', en: 'Play with a friend' },
    invite: {
        ko: '4자리 방 코드로 친구를 초대해요.',
        en: 'Invite a friend with a 4-digit room code.',
    },
    aiLevel: { ko: 'AI 난이도', en: 'AI difficulty' },
    beginner: { ko: '입문', en: 'Beginner' },
    standard: { ko: '일반', en: 'Standard' },
    practice: { ko: 'AI 연습', en: 'AI practice' },
    practiceDetail: {
        ko: 'AI 오리와 바로 한 판 연습해요.',
        en: 'Practice against an AI duck right away.',
    },
    backToDuel: { ko: '← 대전 종류 선택', en: '← Duel modes' },
    host: { ko: '방 만들기', en: 'Create room' },
    ownCode: { ko: '내 방 코드', en: 'Your room code' },
    copy: { ko: '코드 복사', en: 'Copy code' },
    friendCode: { ko: '친구의 방 코드', en: "Friend's room code" },
    codePlaceholder: { ko: '4자리 코드', en: '4-digit code' },
    join: { ko: '참가', en: 'Join' },
    game: { ko: '덕 볼링 경기', en: 'Duck Bowling match' },
    menu: { ko: '메뉴', en: 'Menu' },
    progress: { ko: '라운드 진행', en: 'Round progress' },
    health: { ko: '체력', en: 'Health' },
    you: { ko: '나', en: 'You' },
    yourScore: { ko: '내 처치 점수', en: 'Your score' },
    opponent: { ko: '상대', en: 'Opponent' },
    opponentScore: { ko: '상대 처치 점수', en: 'Opponent score' },
    court: { ko: '덕 볼링 경기장', en: 'Duck Bowling court' },
    opponentCourt: { ko: '상대 코트', en: 'Opponent court' },
    firstGuide: { ko: '첫 플레이 안내', en: 'First-play guide' },
    skip: { ko: '건너뛰기', en: 'Skip' },
    controls: { ko: '대시와 굴리기', en: 'Dash and roll' },
    moveAria: {
        ko: '왼쪽 대시. 원하는 방향을 길게 누르면 대시가 충전될 때마다 이동합니다. 키보드는 WASD.',
        en: 'Left dash pad. Hold a direction to dash whenever charged. Keyboard: WASD.',
    },
    dash: { ko: '대시', en: 'Dash' },
    balls: { ko: '공', en: 'Balls' },
    rollAria: { ko: '오른쪽 굴리기 영역', en: 'Right roll pad' },
    installApp: { ko: '앱 설치', en: 'Install app' },
    offlineHome: {
        ko: '오프라인 · 친구 대전은 인터넷 연결이 필요해요.',
        en: 'Offline · Online duels require an internet connection.',
    },
    offlineDuel: {
        ko: '친구 대전은 인터넷 연결이 필요해요. 캠페인과 AI 연습을 이용할 수 있어요.',
        en: 'Friend duels require internet. Campaign and AI practice are available.',
    },
});
export function localizePage() {
    LOCALE.applyPage(document, PAGE);
    // The PWA generator owns the static description and social metadata.
    document.querySelector('meta[name="description"]')?.setAttribute('content', PAGE.description());
    const intro = document.getElementById('game-intro');
    if (intro) LOCALE.applyPage(intro.content, PAGE);
}
