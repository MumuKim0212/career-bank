from app.lib.tech_dictionary import TECH, normalize_tag, normalize_tags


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
