import pytest

from app.lib.tech_dictionary import TECH, normalize_tag, normalize_tags, unused_tags, unused_with_reasons


def test_dictionary_has_all_entries_of_the_ts_original():
    assert len(TECH) == 51


def test_maps_aliases_to_canonical_names():
    assert normalize_tag("nodejs") == {"name": "Node.js", "kind": "tech"}
    assert normalize_tag(" spring boot ") == {"name": "Spring Boot", "kind": "tech"}
    assert normalize_tag("K8S") == {"name": "Kubernetes", "kind": "tech"}
    assert normalize_tag("스프링") == {"name": "Spring", "kind": "tech"}


def test_unknown_words_are_free_tags():
    assert normalize_tag("성능  개선") == {"name": "성능 개선", "kind": "free"}
    assert normalize_tag("   ") is None


def test_normalize_tags_dedupes_after_normalization():
    assert normalize_tags(["React", "reactjs", "리액트", "장애 대응"]) == [
        {"name": "React", "kind": "tech"},
        {"name": "장애 대응", "kind": "free"},
    ]


@pytest.mark.parametrize(
    ("requirement", "answer", "tags", "expected"),
    [
        ("쿠버네티스 운영", "서버를 운영했습니다", ["Kubernetes"], ["Kubernetes"]),  # alias in the posting
        ("Kubernetes 운영", "k8s로 배포했습니다", ["Kubernetes"], []),  # alias in the answer
        ("spring-boot 개발", "스프링 부트로 만들었습니다", ["Spring Boot"], []),
        ("Spring Boot 개발", "API를 만들었습니다", ["Spring", "Spring Boot"], ["Spring Boot"]),
        ("Google Cloud, ES6 series", "", ["Go", "Elasticsearch"], []),  # short names inside other words
        ("Go로 개발, ES 운영", "Google에 배포", ["Go", "Elasticsearch"], ["Go", "Elasticsearch"]),
        ("Node.js 개발", "", ["JavaScript", "Node.js"], ["Node.js"]),
        ("인터뷰 진행", "", ["Vue.js"], []),
        ("C++ 또는 C# 경험", "C#으로 만들었습니다", ["C++", "C#"], ["C++"]),
        ("성능개선 경험, API 설계", "RAPID 방식", ["성능 개선", "API"], ["성능 개선", "API"]),  # free tags
        ("협업 능력", "디자이너와 협업했습니다", ["협업"], []),
        ("Kafka 경험", "", ["Redis"], []),  # not in the posting
        ("경험", "", ["--"], []),
    ],
)
def test_unused_tags(requirement, answer, tags, expected):
    assert unused_tags([requirement], answer, tags) == expected


def test_unused_with_reasons_unions_names_and_picks():
    reqs = ["Redis 운영", "메시지 큐 경험", "대용량 트래픽"]
    tags = ["Redis", "Kafka", "Docker"]
    picks = [
        {"requirements": ["메시지 큐 경험"], "tags": ["Kafka", "Docker"]},
        {"requirements": ["대용량 트래픽", "메시지 큐 경험"], "tags": ["Kafka", "Redis"]},
    ]
    assert unused_with_reasons(reqs, "도커로 배포했습니다.", tags, picks) == {
        "Redis": ["Redis 운영", "대용량 트래픽", "메시지 큐 경험"],
        "Kafka": ["메시지 큐 경험", "대용량 트래픽"],
    }
    assert unused_with_reasons(reqs, "", tags, []) == {"Redis": ["Redis 운영"]}
