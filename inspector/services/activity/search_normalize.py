"""Arabic-aware search normalization.

Mirrors the frontend helper in
``inspector/frontend/src/lib/utils/fuzzy-match.ts`` so the
``/api/public/reciters?search=`` query and any future server-side fuzzy
match produce the same results as the in-browser dropdown filter.

Keep this in lockstep with the frontend implementation — the symmetry is
load-bearing for the picker's "search same string everywhere" promise.
"""

from __future__ import annotations

import re
import unicodedata

# Strip diacritics + Quranic annotation marks (mirrors the frontend regex
# character classes; one-to-one with the SearchableSelect implementation).
_DIACRITIC_RE = re.compile(
    "["
    "ؐ-ؚ"  # Quranic annotations
    "ً-ٟ"  # Tanwin, sukun, shaddah, kasrah, etc.
    "ٰ"  # Superscript alef
    "ۖ-ۜ"
    "۟-ۤ"
    "ۧۨ"
    "۪-ۭ"
    "]"
)
# Latin accent folding ("Türkiye" ~ "turkiye"): NFD, drop combining marks in
# these blocks, NFC. Arabic hamza/madda marks are outside them, so NFC
# recomposes آ/أ/إ/ؤ/ئ unchanged before the Arabic steps below.
_LATIN_COMBINING_RE = re.compile("[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff]")
_ALIF_VARIANTS_RE = re.compile("[أإآٱ]")
_TAA_MARBUTA_RE = re.compile("ة")
_ALIF_MAQSURA_RE = re.compile("ى")


def normalize_arabic(s: str) -> str:
    """Strip diacritics + normalize alif / taa-marbuta / alif-maqsura variants.

    Returns a lowercased ASCII-friendly string suitable for substring matching.
    Latin text is lower-cased and accent-folded (ü→u, é→e, ı→i).
    """
    if not s:
        return ""
    s = unicodedata.normalize("NFC", _LATIN_COMBINING_RE.sub("", unicodedata.normalize("NFD", s)))
    s = _DIACRITIC_RE.sub("", s)
    s = _ALIF_VARIANTS_RE.sub("ا", s)
    s = _TAA_MARBUTA_RE.sub("ه", s)
    s = _ALIF_MAQSURA_RE.sub("ي", s)
    return s.lower().replace("ı", "i")


def matches(haystack: str, needle: str) -> bool:
    """Case-insensitive Arabic-normalized substring match."""
    if not needle:
        return True
    return normalize_arabic(needle) in normalize_arabic(haystack)
