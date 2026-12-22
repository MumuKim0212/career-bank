"""Hides phone numbers and email addresses in text that leaves for the LLM provider."""

import re

# Up to three separator characters between number groups: "010-1234-5678", "010 - 1234 - 5678", "02) 123-4567".
_SEP = r"[-.)\u2010-\u2015 \t]"

# Experience ids in prompts are UUIDs whose digits can look like a phone number, so they are matched first and kept.
# Mobile numbers may have no separators; landlines need them, or any nine digits starting with 0 would match.
# shortcut: Korean numbers only; add other country codes when users have them.
_CONTACT_RE = re.compile(
    r"(?P<id>[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})"
    r"|(?P<email>[A-Za-z0-9_.%+-]{1,64}@(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,})"
    r"|(?P<phone>(?<!\d)(?<!\d[.,])(?:"
    rf"(?:\+?82{_SEP}{{0,3}}\(?0?\)?|\(?0)1[016789]{_SEP}{{0,3}}\d{{3,4}}{_SEP}{{0,3}}\d{{4}}"
    rf"|(?:\+82{_SEP}{{0,3}}\(?0?\)?|\(?0)(?:2|[3-6][1-5]|70|50\d){_SEP}{{1,3}}\d{{3,4}}{_SEP}{{1,3}}\d{{4}}"
    r")(?!\d))"
)

_REPLACEMENT = {"email": "(이메일)", "phone": "(전화번호)"}


def mask_contacts(text: str) -> str:
    return _CONTACT_RE.sub(lambda m: _REPLACEMENT.get(m.lastgroup, m[0]), text)
