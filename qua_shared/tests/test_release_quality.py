from qua_shared.release_quality import KNOWN_ISSUES, VERIFIED, release_quality


def test_verse_gaps_block_verified_but_whole_surahs_and_basmala_do_not():
    assert release_quality("clean", "") == VERIFIED
    assert release_quality("clean", "1:1") == VERIFIED
    assert release_quality("clean", "7:162") == KNOWN_ISSUES
    assert release_quality("clean", "1:1, 55:66-67") == KNOWN_ISSUES
    assert release_quality("clean", "1:1,3") == KNOWN_ISSUES
    assert release_quality("almost_clean", "") == KNOWN_ISSUES
