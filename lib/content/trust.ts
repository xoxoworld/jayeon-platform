/**
 * ⚠️ 포트폴리오 데모용 가상 데이터. 실제 회사 · 인증 · 고객 · 협력사가 아님.
 *
 * Rules (checked in tests/unit/homeTrust.test.ts):
 * - Certification numbers use the "데모-0000-00" form, never a real registration format.
 * - Partners are made-up names shown as text only; never a real company name or logo.
 * - Testimonials carry no names, ratings or dates: only "region · work type 고객".
 * - HISTORY starts in 2011 to match the "15년+" career figure in site_stats; change both together.
 */

export type Certification = { name: string; issuer: string; number: string };
/** Linked to the first completed work with the same category and region (ids differ per environment). */
export type Testimonial = { quote: string; who: string; category: string; regionCode: string };
export type HistoryItem = { year: number; month?: number; text: string };
export type Partner = { name: string };
export type Strength = { title: string; desc: string };
export type ProcessStep = { title: string; desc: string };

export const CERTIFICATIONS: Certification[] = [
  { name: "실내건축공사업 등록", issuer: "데모시청", number: "데모-0001-11" },
  { name: "철강구조물공사업 등록", issuer: "데모시청", number: "데모-0002-14" },
  { name: "토공사업 등록", issuer: "데모시청", number: "데모-0003-16" },
  { name: "방수공사업 등록", issuer: "데모시청", number: "데모-0004-19" },
  { name: "품질경영시스템 인증", issuer: "데모인증원", number: "데모-0005-22" },
];

export const TESTIMONIALS: Testimonial[] = [
  {
    quote: "공장 옆 창고 골조를 맡겼는데, 매일 진행 사진을 보내 주셔서 현장에 자주 못 가도 안심이 됐습니다.",
    who: "용인시 · 근린생활시설 골조 고객",
    category: "steel",
    regionCode: "gg-yongin",
  },
  {
    quote: "외벽 균열이 걱정이었는데, 원인부터 설명해 주시고 견적서에 공정별 비용이 나뉘어 있어 비교하기 쉬웠어요.",
    who: "시흥시 · 건물 외벽 보수 고객",
    category: "residence",
    regionCode: "gg-siheung",
  },
  {
    quote: "영업을 쉬지 않도록 공사 시간을 맞춰 주셨고, 약속한 날짜에 데크 공사를 마쳤습니다.",
    who: "안양시 · 상가 데크 공사 고객",
    category: "commercial",
    regionCode: "gg-anyang",
  },
  {
    quote: "주차장 바닥 도장 후에도 한 번 더 들러 상태를 확인해 주셔서 믿음이 갔습니다.",
    who: "수원시 · 주차장 바닥 도장 고객",
    category: "floor",
    regionCode: "gg-suwon",
  },
];

export const HISTORY: HistoryItem[] = [
  { year: 2026, month: 4, text: "온라인 방문 예약 · 견적문의 창구 개설" },
  { year: 2025, month: 9, text: "누적 시공 현장 500곳 돌파" },
  { year: 2024, month: 3, text: "에폭시 · 우레탄 바닥 전담 시공팀 구성" },
  { year: 2022, month: 11, text: "품질경영시스템 인증 취득" },
  { year: 2021, month: 6, text: "상업공간 리모델링 분야 확대" },
  { year: 2019, month: 8, text: "방수공사업 등록" },
  { year: 2018, month: 2, text: "자재 보관 창고 이전 · 확장" },
  { year: 2016, month: 5, text: "토공사업 등록, 토목 · 철거 공사 시작" },
  { year: 2014, month: 10, text: "철강구조물공사업 등록" },
  { year: 2013, month: 3, text: "주거 인테리어 시공 100곳 달성" },
  { year: 2011, month: 7, text: "자연건축 설립, 실내건축공사업 등록" },
];

export const PARTNERS: Partner[] = [
  { name: "데모스틸" },
  { name: "포트폴리오자재" },
  { name: "샘플판넬" },
  { name: "예시레미콘" },
  { name: "데모타일" },
  { name: "견본도장" },
  { name: "가상방수" },
  { name: "데모중기" },
];

export const STRENGTHS: Strength[] = [
  { title: "직영 시공", desc: "하도급 없이 자체 시공팀이 처음부터 끝까지 맡습니다." },
  { title: "투명한 견적", desc: "공정별 자재 · 인건비를 나눠 적은 견적서를 드립니다." },
  { title: "하자 보수", desc: "준공 후에도 점검하고, 문제가 생기면 직접 고칩니다." },
  { title: "안전 관리", desc: "작업 전 안전 점검과 현장 정리를 매일 기록합니다." },
];

export const PROCESS_STEPS: ProcessStep[] = [
  { title: "상담 및 현장 확인", desc: "전화 · 온라인으로 상담한 뒤 직접 현장을 방문해 상태와 조건을 확인합니다." },
  { title: "견적 및 계약", desc: "공사 범위와 일정, 공정별 비용을 투명하게 안내하고 계약합니다." },
  { title: "설계 · 자재 확정", desc: "도면과 마감 자재를 함께 정하고 공정표를 공유합니다." },
  { title: "시공", desc: "협의한 내용대로 시공하고 진행 상황을 사진으로 알려 드립니다." },
  { title: "준공 검수", desc: "고객과 함께 마감 상태를 꼼꼼히 확인합니다." },
  { title: "사후 관리", desc: "준공 후 점검하고, 하자가 생기면 직접 보수합니다." },
];
