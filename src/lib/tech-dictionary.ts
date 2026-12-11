// Canonical tech names and their aliases. Anything not listed is a free tag.
const TECH: Record<string, string[]> = {
  Java: [],
  Kotlin: [],
  Python: ["파이썬"],
  JavaScript: ["js", "자바스크립트"],
  TypeScript: ["ts", "타입스크립트"],
  Go: ["golang"],
  "C++": ["cpp"],
  "C#": ["csharp"],
  Rust: [],
  Swift: [],
  Dart: [],
  SQL: [],
  Spring: ["스프링"],
  "Spring Boot": ["springboot", "스프링부트"],
  JPA: [],
  Django: ["장고"],
  FastAPI: [],
  Flask: [],
  "Node.js": ["node", "nodejs", "노드"],
  Express: ["expressjs"],
  NestJS: ["nest"],
  React: ["reactjs", "리액트"],
  "Next.js": ["next", "nextjs"],
  "Vue.js": ["vue", "vuejs", "뷰"],
  Flutter: ["플러터"],
  "React Native": ["rn"],
  MySQL: [],
  PostgreSQL: ["postgres", "postgre", "포스트그레스"],
  Oracle: ["oracledb"],
  MongoDB: ["mongo", "몽고db"],
  Redis: ["레디스"],
  Elasticsearch: ["elastic", "es", "엘라스틱서치"],
  Kafka: ["apachekafka", "카프카"],
  RabbitMQ: [],
  Docker: ["도커"],
  Kubernetes: ["k8s", "쿠버네티스"],
  AWS: ["amazonwebservices"],
  GCP: ["googlecloud", "googlecloudplatform"],
  Azure: [],
  Linux: ["리눅스"],
  Nginx: [],
  Git: [],
  "GitHub Actions": [],
  Jenkins: [],
  Terraform: [],
  GraphQL: [],
  gRPC: [],
  WebSocket: ["websockets", "웹소켓"],
  Netty: [],
  LangChain: ["랭체인"],
  LangGraph: [],
};

const key = (s: string) => s.toLowerCase().replace(/[\s._-]/g, "");

const LOOKUP = new Map<string, string>(
  Object.entries(TECH).flatMap(([name, aliases]) => [name, ...aliases].map((a) => [key(a), name] as const)),
);

export type Tag = { name: string; kind: "tech" | "free" };

export function normalizeTag(raw: string): Tag | null {
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return null;
  const tech = LOOKUP.get(key(text));
  return tech ? { name: tech, kind: "tech" } : { name: text, kind: "free" };
}

// Normalize and drop duplicates (first one wins).
export function normalizeTags(raw: string[]): Tag[] {
  const seen = new Map<string, Tag>();
  for (const r of raw) {
    const t = normalizeTag(r);
    if (t && !seen.has(t.name)) seen.set(t.name, t);
  }
  return [...seen.values()];
}
