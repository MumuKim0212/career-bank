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
