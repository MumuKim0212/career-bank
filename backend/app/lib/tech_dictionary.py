"""Canonical tech names and their aliases. Anything not listed is a free tag."""

import re
from typing import TypedDict

TECH: dict[str, list[str]] = {
    "Java": [],
    "Kotlin": [],
    "Python": ["파이썬"],
    "JavaScript": ["js", "자바스크립트"],
    "TypeScript": ["ts", "타입스크립트"],
    "Go": ["golang"],
    "C++": ["cpp"],
    "C#": ["csharp"],
    "Rust": [],
    "Swift": [],
    "Dart": [],
    "SQL": [],
    "Spring": ["스프링"],
    "Spring Boot": ["springboot", "스프링부트"],
    "JPA": [],
    "Django": ["장고"],
    "FastAPI": [],
    "Flask": [],
    "Node.js": ["node", "nodejs", "노드"],
    "Express": ["expressjs"],
    "NestJS": ["nest"],
    "React": ["reactjs", "리액트"],
    "Next.js": ["next", "nextjs"],
    "Vue.js": ["vue", "vuejs", "뷰"],
    "Flutter": ["플러터"],
    "React Native": ["rn"],
    "MySQL": [],
    "PostgreSQL": ["postgres", "postgre", "포스트그레스"],
    "Oracle": ["oracledb"],
    "MongoDB": ["mongo", "몽고db"],
    "Redis": ["레디스"],
    "Elasticsearch": ["elastic", "es", "엘라스틱서치"],
    "Kafka": ["apachekafka", "카프카"],
    "RabbitMQ": [],
    "Docker": ["도커"],
    "Kubernetes": ["k8s", "쿠버네티스"],
    "AWS": ["amazonwebservices"],
    "GCP": ["googlecloud", "googlecloudplatform"],
    "Azure": [],
    "Linux": ["리눅스"],
    "Nginx": [],
    "Git": [],
    "GitHub Actions": [],
    "Jenkins": [],
    "Terraform": [],
    "GraphQL": [],
    "gRPC": [],
    "WebSocket": ["websockets", "웹소켓"],
    "Netty": [],
    "LangChain": ["랭체인"],
    "LangGraph": [],
}


def _key(s: str) -> str:
    return re.sub(r"[\s._-]", "", s.lower())


_LOOKUP = {_key(a): name for name, aliases in TECH.items() for a in [name, *aliases]}


class Tag(TypedDict):
    name: str
    kind: str  # "tech" | "free"


def normalize_tag(raw: str) -> Tag | None:
    text = re.sub(r"\s+", " ", raw.strip())
    if not text:
        return None
    tech = _LOOKUP.get(_key(text))
    return {"name": tech, "kind": "tech"} if tech else {"name": text, "kind": "free"}


# Normalize and drop duplicates (first one wins).
def normalize_tags(raw: list[str]) -> list[Tag]:
    seen: dict[str, Tag] = {}
    for r in raw:
        t = normalize_tag(r)
        if t and t["name"] not in seen:
            seen[t["name"]] = t
    return list(seen.values())


# Spaces and punctuation inside a name may differ ("spring-boot"). Letters or digits right next to it make it another word
# ("Go" in "Google"), but a Korean particle may follow ("Go로").
def _pattern(names: list[str], hangul_start: str = "") -> re.Pattern:
    keys = sorted({_key(n) for n in names}, key=len, reverse=True)  # "Spring Boot" before "Spring"
    words = [("" if k[0].isascii() else hangul_start) + r"[\s._-]*".join(map(re.escape, k)) for k in keys]
    return re.compile(rf"(?<![A-Za-z0-9])(?:{'|'.join(words)})(?![A-Za-z0-9])", re.IGNORECASE)


_TECH = _pattern(list(_LOOKUP), hangul_start="(?<![가-힣])")  # "뷰" is not in "인터뷰"


def _mentioned(text: str, tags: list[str]) -> set[str]:
    tech = {_LOOKUP[_key(m)] for m in _TECH.findall(text)}
    return {t for t in tags if (t in tech if t in TECH else _key(t) and _pattern([t]).search(text))}


# The user's own keywords that the job posting asks for and the answer does not mention.
def unused_tags(requirements: list[str], answer: str, tags: list[str]) -> list[str]:
    asked = _mentioned("\n".join(requirements), tags)
    used = _mentioned(answer, tags)
    return [t for t in dict.fromkeys(tags) if t in asked - used]


class Pick(TypedDict):
    requirements: list[str]  # what the recommendation said this experience supports
    tags: list[str]  # that experience's own tags


# Tag name -> the requirements that ask for it, for tags the answer leaves out.
# By name: the posting names the tag. By pick: the recommendation matched an experience to a requirement
# ("메시지 큐 경험" -> the experience tagged Kafka), so every tag of that experience the answer leaves out is listed.
def unused_with_reasons(requirements: list[str], answer: str, tags: list[str], picks: list[Pick]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for t in unused_tags(requirements, answer, tags):
        out[t] = [r for r in requirements if t in _mentioned(r, [t])]
    for p in picks:
        if not p["requirements"]:
            continue
        used = _mentioned(answer, p["tags"])
        for t in dict.fromkeys(p["tags"]):
            if t in used:
                continue
            reasons = out.setdefault(t, [])
            reasons.extend(r for r in p["requirements"] if r not in reasons)
    return out
