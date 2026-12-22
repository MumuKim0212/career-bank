// Writing guide per question type, used as rules in the recommend and generate prompts.
type Guide = { type: string; asks: string; pick: string; flow: string; tip: string; avoid: string };

const GUIDES: Guide[] = [
  {
    type: "지원동기·입사 후 포부",
    asks: "왜 이 회사와 직무인지, 들어와서 무엇을 할 수 있는지",
    pick: "지원 직무와 하는 일이 가장 가까운 경험",
    flow: "직무와 이어지는 경험 → 그 경험에서 직접 한 일 → 이 직무에서 이어 가고 싶은 일",
    tip: "포부는 경험에서 해 본 일을 넓히는 방향으로 씁니다.",
    avoid: "회사 칭찬만 늘어놓기, 공고 문구를 그대로 옮기기, 자료에 없는 지원 계기 만들기",
  },
  {
    type: "직무 역량·기술",
    asks: "직무에 필요한 기술을 실제로 써서 일해 봤는지",
    pick: "기술을 쓴 이유나 방법이 구체적으로 적힌 경험",
    flow: "내세울 역량 한 문장 → 그 역량을 쓴 상황 → 기술을 어떻게 썼는지 → 결과",
    tip: "기술 이름보다 그 기술로 무엇을 했는지를 앞에 둡니다.",
    avoid: "기술 이름만 나열하기, 숙련도를 스스로 평가하기",
  },
  {
    type: "문제 해결·도전",
    asks: "어려운 문제를 어떻게 파악하고 풀었는지",
    pick: "문제·배경과 한 일이 모두 적힌 경험",
    flow: "문제 상황 → 원인을 찾은 과정 → 고른 방법과 직접 한 일 → 결과",
    tip: "원인을 찾은 과정에 분량을 가장 많이 씁니다.",
    avoid: "상황 설명이 절반을 넘기기, 결과만 강조하기",
  },
  {
    type: "협업·갈등",
    asks: "다른 사람과 함께 일하면서 본인이 어떤 역할을 했는지",
    pick: "팀 구성이나 다른 사람과 주고받은 일이 적힌 경험(혼자 한 경험은 뒤로)",
    flow: "함께한 상황과 본인의 역할 → 생긴 문제나 의견 차이 → 본인이 한 행동 → 달라진 점",
    tip: "팀이 한 일과 본인이 한 일을 구분해서 씁니다.",
    avoid: "상대 탓하기, 팀 성과를 본인 성과처럼 쓰기, 자료에 없는 갈등 만들기",
  },
  {
    type: "실패·극복",
    asks: "잘 안 된 일을 어떻게 받아들이고 바꿨는지",
    pick: "잘 안 된 일이나 사고, 그 뒤에 한 행동이 적힌 경험",
    flow: "잘 안 된 일 → 본인이 본 원인 → 그 뒤에 바꾼 행동 → 배운 점",
    tip: "잘 안 된 일을 먼저 분명하게 밝힙니다.",
    avoid: "실패가 아닌 일을 실패로 꾸미기, 남이나 환경 탓하기",
  },
  {
    type: "성장과정·가치관·성격",
    asks: "어떤 태도로 일하는 사람인지",
    pick: "태도나 판단 기준이 행동으로 드러나는 경험",
    flow: "태도나 가치관 한 문장 → 그것이 드러난 경험 → 일할 때 어떻게 이어지는지",
    tip: "추상적인 말은 하나만 쓰고 행동으로 보여 줍니다.",
    avoid: "어린 시절부터 순서대로 쓰기, 자료에 없는 가족·학교 이야기 만들기",
  },
];

// The model picks the matching type itself: no extra LLM call, and questions that mix types still work.
const MATCH = `문항이 아래 어느 유형에 가까운지 보고 그 유형의 안내를 따릅니다. 두 유형이 섞인 문항은 둘 다 참고하고, 맞는 유형이 없으면 문항이 묻는 것만 따릅니다.`;

export const RECOMMEND_GUIDE = `문항 유형별 안내:
${MATCH}
${GUIDES.map((g) => `- ${g.type}\n  묻는 것: ${g.asks}\n  고를 경험: ${g.pick}`).join("\n")}`;

export const GENERATE_GUIDE = `문항 유형별 안내:
${MATCH}
안내보다 위의 규칙이 먼저입니다. 흐름 가운데 경험 자료에 없는 단계는 지어내지 말고 건너뜁니다. 유형 이름이나 단계 이름은 답변에 쓰지 않습니다.
${GUIDES.map((g) => `- ${g.type}\n  묻는 것: ${g.asks}\n  흐름: ${g.flow}\n  요령: ${g.tip}\n  피할 것: ${g.avoid}`).join("\n")}`;
