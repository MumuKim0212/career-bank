# career-db

내 경력을 경험 단위로 정리해 두고, 자소서 문항마다 근거가 있는 답변 초안으로 다시 쓰는 서비스.

- 기획서: [docs/proposal.md](docs/proposal.md), 변경점: [docs/proposal-changes.md](docs/proposal-changes.md)
- 구현 계획: [docs/implementation-plan.md](docs/implementation-plan.md)
- 진행 상황: [docs/progress.md](docs/progress.md)
- 전환 절차: [docs/cutover.md](docs/cutover.md)
- 디자인 시스템: [DESIGN.md](DESIGN.md)

## 실행

Python·React 이전본은 [backend/README.md](backend/README.md)와 [frontend/README.md](frontend/README.md)를 본다. 아래는 현재 배포 중인 Next.js 앱이다.

`.env.example`을 `.env.local`로 복사해 값을 채운 뒤:

```bash
npm install
npm run db:migrate
npm run dev
```

## 명령

| 명령 | 내용 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm test` | 단위 테스트(Vitest) |
| `npm run lint` | ESLint |
| `npm run db:generate` | 스키마 변경으로 마이그레이션 생성 |
| `node --env-file=.env.local scripts/metrics.mjs` | 파일럿 지표 집계 |
| `node --env-file=.env.local evals/verification/run-gemini.mjs 3` | 검증 평가셋 실행([evals/verification/README.md](evals/verification/README.md)) |
