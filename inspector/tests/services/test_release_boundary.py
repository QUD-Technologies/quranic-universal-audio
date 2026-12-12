"""The release pre-check finds chapter files holding another surah's segments."""

from services.admin.release_boundary import foreign_chapters_in


def _seg(ref: str, start: int, end: int) -> dict:
    return {"matched_ref": ref, "time_start": start, "time_end": end}


def test_flags_next_surah_appended_to_a_chapter_file():
    entries = [
        {"ref": "87", "segments": [
            _seg("Basmala", 0, 4000),  # opener rows are not verse refs
            _seg("87:1:1-87:1:4", 4000, 9000),
            _seg("87:19:1-88:1:3", 95000, 105000),  # crosses into 88: starts in 87, kept
            _seg("88:1:1-88:2:4", 105000, 112000),
            _seg("89:1:1-89:1:1", 900000, 903000),
        ]},
        {"ref": "88", "segments": [_seg("88:1:1-88:26:4", 0, 300000)]},
        {"ref": "2:255", "segments": [_seg("3:1:1-3:1:1", 0, 1000)]},  # by-ayah entry: skipped
    ]

    assert foreign_chapters_in(entries) == [
        {"chapter": 87, "surahs": [88, 89], "segments": 2, "start_ms": 105000, "end_ms": 903000},
    ]
