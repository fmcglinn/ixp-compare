"""sizes tests against small hand-built export trees."""

import gzip
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sizes  # noqa: E402


def tree(root: Path, files: dict[str, bytes]) -> Path:
    for rel, data in files.items():
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return root


def gz(data: bytes) -> int:
    return len(gzip.compress(data, 9, mtime=0))


def test_kind_replaces_all_digit_names_only():
    assert sizes.kind_of(Path("ix/26.json")) == "ix/<n>.json"
    assert sizes.kind_of(Path("v1/ix/26.json")) == "v1/ix/<n>.json"
    assert sizes.kind_of(Path("v1/net/bucket/255.json")) == "v1/net/bucket/<n>.json"
    assert sizes.kind_of(Path("v1/ix/index.json")) == "v1/ix/index.json"
    assert sizes.kind_of(Path("nets.json")) == "nets.json"
    assert sizes.kind_of(Path("v1/schema/ix.schema.json")) == "v1/schema/*"


def test_measure_groups_by_kind_and_totals(tmp_path):
    a, b, idx = b"a" * 500, b"b" * 2000, b'{"x":1}'
    r = sizes.measure(tree(tmp_path, {"ix/1.json": a, "ix/2.json": b, "index.json": idx}))
    ix = r.kinds["ix/<n>.json"]
    assert (ix.files, ix.raw, ix.gz) == (2, 2500, gz(a) + gz(b))
    assert ix.largest == max(gz(a), gz(b))
    assert r.kinds["index.json"].files == 1
    assert (r.total.files, r.total.raw) == (3, 2500 + len(idx))
    assert r.total.gz == gz(a) + gz(b) + gz(idx)


OVERLAP = "Overlap of the three largest IXs"
MY_ASN = "My ASN: looking one network up"
FAC_PEERS = "Facility peers: the two largest facilities"


def test_views_need_every_file_they_add_up(tmp_path):
    files = {f"v1/ix/{i}.json": bytes([65 + i]) * (100 * i) for i in range(1, 5)}
    r = sizes.measure(tree(tmp_path / "a", files))
    top3 = sorted((gz(d) for d in files.values()), reverse=True)[:3]
    assert r.scenarios[OVERLAP] == sum(top3)
    # No membership map, buckets or facility files in this tree.
    assert r.scenarios[MY_ASN] is None
    assert r.scenarios[FAC_PEERS] is None

    two = sizes.measure(tree(tmp_path / "b", {"ix/1.json": b"x", "ix/2.json": b"y"}))
    assert two.scenarios[OVERLAP] is None


def test_views_for_the_asn_and_facility_tabs(tmp_path):
    files = {
        "v1/net/membership.json": b"m" * 900,
        "v1/net/bucket/0.json": b"0" * 100,
        "v1/net/bucket/1.json": b"1" * 5000,
        "v1/fac/index.json": b"i" * 700,
        "v1/fac/1.json": b"p" * 10,
        "v1/fac/2.json": b"q" * 4000,
        "v1/fac/3.json": b"r" * 3000,
        # An IX index is not a per-IX file and a facility index is not a per-facility file.
        "v1/ix/index.json": b"z" * 9000,
    }
    r = sizes.measure(tree(tmp_path, files))
    g = {k: gz(v) for k, v in files.items()}
    assert r.scenarios[MY_ASN] == (
        g["v1/net/membership.json"] + max(g["v1/net/bucket/0.json"], g["v1/net/bucket/1.json"])
    )
    assert r.scenarios[FAC_PEERS] == g["v1/fac/index.json"] + sum(
        sorted((g[f"v1/fac/{i}.json"] for i in (1, 2, 3)), reverse=True)[:2]
    )
    assert r.scenarios[OVERLAP] is None


def test_views_charge_an_export_for_its_whole_network_and_facility_files(tmp_path):
    files = {
        "nets.json": b"n" * 50000,
        "facs.json": b"f" * 20000,
        "ix/1.json": b"a" * 100,
        "ix/2.json": b"b" * 200,
        "ix/3.json": b"c" * 300,
    }
    r = sizes.measure(tree(tmp_path, files))
    g = {k: gz(v) for k, v in files.items()}
    assert r.scenarios[OVERLAP] == g["nets.json"] + g["ix/1.json"] + g["ix/2.json"] + g["ix/3.json"]
    assert r.scenarios[MY_ASN] == g["nets.json"]
    assert r.scenarios[FAC_PEERS] == g["facs.json"] + g["nets.json"]


def test_change_wording():
    assert sizes.change(1024, 2048) == "+1.0 KB (+100.0%)"
    assert sizes.change(2048, 1024) == "-1.0 KB (-50.0%)"
    assert sizes.change(10, 10) == "no change"
    assert sizes.change(None, 10) == "new"
    assert sizes.change(10, None) == "removed"


def test_compare_shows_a_kind_that_is_on_one_side_only(tmp_path):
    before = sizes.measure(tree(tmp_path / "before", {"nets.json": b"n" * 4000, "ix/1.json": b"a" * 100}))
    after = sizes.measure(tree(tmp_path / "after", {"v1/ix/1.json": b"a" * 300, "ix/1.json": b"a" * 100}))
    rows = {r[0]: r for r in sizes.tables(after, before)[0][2]}
    assert rows["nets.json"][1] == "1 → none" and rows["nets.json"][4] == "removed"
    assert rows["v1/ix/<n>.json"][1] == "none → 1" and rows["v1/ix/<n>.json"][4] == "new"
    assert rows["ix/<n>.json"][4] == "no change"
    assert rows["Whole export"][1] == "2 → 2"


def test_render_plain_and_markdown(tmp_path):
    r = sizes.measure(tree(tmp_path, {"ix/1.json": b"a" * 100}))
    plain = sizes.render(r)
    assert "ix/<n>.json" in plain and "Whole export" in plain and "|" not in plain
    md = sizes.render(r, markdown=True)
    assert "| Kind | Files | Raw | Gzip | Largest file (gzip) |" in md
    assert "|---|---|---|---|---|" in md
    # <n> bare in Markdown is an HTML tag, which a renderer drops.
    assert "| `ix/<n>.json` | 1 |" in md and "| Whole export | 1 |" in md


def test_main_reports_and_rejects_a_missing_directory(tmp_path, capsys):
    tree(tmp_path / "a", {"ix/1.json": b"a" * 100})
    tree(tmp_path / "b", {"ix/1.json": b"a" * 200})
    assert sizes.main(["--dir", str(tmp_path / "a"), "--compare", str(tmp_path / "b")]) == 0
    assert "before → after" in capsys.readouterr().out
    assert sizes.main(["--dir", str(tmp_path / "missing")]) == 1
    assert "not a directory" in capsys.readouterr().err
