# career-db

내 경력을 경험 단위로 정리해 두고, 자소서 문항마다 근거가 있는 답변 초안으로 다시 쓰는 서비스.

- 기획: [docs/intent/career-db.md](docs/intent/career-db.md)
- 계획: [docs/PLAN.md](docs/PLAN.md)
- 디자인 시스템: [design-system/career-db/MASTER.md](design-system/career-db/MASTER.md)

## 실행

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
