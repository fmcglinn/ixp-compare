"""validate tests: the exporter's own output passes, and each kind of break is caught."""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import export  # noqa: E402
import validate  # noqa: E402
from test_export import data, db  # noqa: E402, F401  (the fixture database and its export)


@pytest.fixture
def out(tmp_path, data):  # noqa: F811
    path = tmp_path / "out"
    export.write(path, data)
    return path


def found(out: Path) -> list[str]:
    return list(validate.problems(out / "v1"))


def edit(path: Path, change) -> None:
    doc = json.loads(path.read_text())
    change(doc)
    path.write_text(json.dumps(doc))


def test_constants_match_the_exporter():
    assert validate.FORMAT_DIR == export.FORMAT_DIR
    assert validate.BUCKETS == export.BUCKETS


def test_every_schema_in_the_repo_has_a_kind_and_the_reverse():
    in_repo = {p.name.removesuffix(".schema.json") for p in export.SCHEMA_DIR.iterdir()}
    assert in_repo == set(validate.KINDS.values())


def test_the_exporters_output_is_valid(out, capsys):
    assert found(out) == []
    assert validate.main(["--dir", str(out)]) == 0
    assert "validated" in capsys.readouterr().out


def test_an_unplanned_field_fails(out, capsys):
    edit(out / "v1" / "ix" / "1.json", lambda d: d.update(tech_email="noc@example.net"))
    assert len(found(out)) == 1
    assert found(out)[0].startswith("ix/1.json: at (the top level): ")
    assert "tech_email" in found(out)[0]
    assert validate.main(["--dir", str(out)]) == 1
    assert "does not match its schema" in capsys.readouterr().err


def test_a_wrong_type_is_reported_with_its_place_in_the_file(out):
    edit(out / "v1" / "ix" / "1.json", lambda d: d["members"][0].update(speed="fast"))
    assert found(out)[0].startswith("ix/1.json: at members/0/speed: ")


def test_a_missing_field_fails(out):
    edit(out / "v1" / "fac" / "100.json", lambda d: d.pop("asns"))
    assert found(out)[0].startswith("fac/100.json: ")
    assert "asns" in found(out)[0]


def test_network_info_is_checked_inside_ix_facility_and_bucket_files(out):
    edit(out / "v1" / "ix" / "1.json", lambda d: d["networks"]["64496"].update(n="short key"))
    edit(out / "v1" / "fac" / "100.json", lambda d: d["networks"]["64496"].pop("info_scope"))
    edit(out / "v1" / "net" / "bucket" / f"{64496 % 256}.json", lambda d: d["64496"].update(ix_ids="1,2"))
    assert sorted(p.split(":")[0] for p in found(out)) == ["fac/100.json", "ix/1.json", "net/bucket/240.json"]


def test_a_key_that_is_not_an_asn_fails(out):
    edit(out / "v1" / "net" / "membership.json", lambda d: d.update({"AS64496": [1]}))
    assert found(out)[0].startswith("net/membership.json: ")


def test_a_file_of_no_known_kind_fails(out):
    (out / "v1" / "nets.json").write_text("{}")
    assert found(out) == ["nets.json: no schema describes this file"]


def test_a_file_that_is_not_json_fails(out):
    (out / "v1" / "meta.json").write_text("{")
    assert found(out)[0].startswith("meta.json: not JSON: ")


def test_a_missing_bucket_or_singleton_fails(out):
    (out / "v1" / "net" / "bucket" / "7.json").unlink()
    (out / "v1" / "net" / "membership.json").unlink()
    assert found(out) == ["net/membership.json: missing", "net/bucket/7.json: missing"]


def test_an_index_and_its_files_must_agree(out):
    (out / "v1" / "ix" / "2.json").unlink()
    extra = json.loads((out / "v1" / "fac" / "100.json").read_text())
    (out / "v1" / "fac" / "999.json").write_text(json.dumps({**extra, "id": 999}))
    assert found(out) == [
        "ix/index.json: lists 2, but ix/2.json is missing",
        "fac/999.json: not listed in fac/index.json",
    ]


def test_a_facility_with_networks_must_have_its_file(out):
    (out / "v1" / "fac" / "100.json").unlink()
    assert found(out) == ["fac/index.json: lists 100, but fac/100.json is missing"]


def test_a_facility_without_networks_must_have_no_file(out):
    assert not (out / "v1" / "fac" / "101.json").exists()  # and the export is valid without it
    index = json.loads((out / "v1" / "fac" / "index.json").read_text())
    entry = next(f for f in index if f["id"] == 101)
    empty = {**{k: v for k, v in entry.items() if k != "net_count"}, "asns": [], "networks": {}}
    (out / "v1" / "fac" / "101.json").write_text(json.dumps(empty))
    # The schema refuses the empty list, and the rule itself is reported as well.
    got = found(out)
    assert got[0].startswith("fac/101.json: at asns: ")
    assert got[1:] == ["fac/101.json: fac/index.json gives 101 no networks, so it must have no file"]
    # The same file with networks in it is still one the index says should not exist.
    full = json.loads((out / "v1" / "fac" / "100.json").read_text())
    (out / "v1" / "fac" / "101.json").write_text(json.dumps({**full, "id": 101}))
    assert found(out) == ["fac/101.json: fac/index.json gives 101 no networks, so it must have no file"]


def test_a_missing_or_broken_schema_fails(out):
    (out / "v1" / "schema" / "meta.schema.json").unlink()
    (out / "v1" / "schema" / "fac.schema.json").write_text('{"type": "no-such-type"}')
    got = found(out)
    assert "schema/meta.schema.json: missing" in got
    assert any(p.startswith("schema/fac.schema.json: not a valid JSON Schema") for p in got)


def bucket(out: Path, asn: int) -> Path:
    return out / "v1" / "net" / "bucket" / f"{asn % 256}.json"


def test_a_network_in_the_wrong_bucket_fails(out):
    record = json.loads(bucket(out, 64496).read_text())["64496"]
    edit(bucket(out, 64496), lambda d: d.pop("64496"))
    edit(bucket(out, 5), lambda d: d.update({"64496": record}))
    assert found(out) == ["net/bucket/5.json: AS64496 belongs in net/bucket/240.json"]


def test_a_bucket_beyond_the_last_fails(out):
    (out / "v1" / "net" / "bucket" / "300.json").write_text("{}")
    assert found(out) == ["net/bucket/300.json: not one of the 256 buckets"]


def test_an_ix_file_must_repeat_the_records_of_its_members_exactly(out):
    ix1 = out / "v1" / "ix" / "1.json"
    whole = ix1.read_text()
    edit(ix1, lambda d: d["networks"].pop("64497"))
    assert found(out) == ["ix/1.json: networks has no entry for AS64497, which has a network record"]

    ix1.write_text(whole)
    edit(ix1, lambda d: d["networks"]["64496"].update(policy_general="Restrictive"))
    assert found(out) == ["ix/1.json: network info for AS64496 differs from its bucket record"]

    ix1.write_text(whole)
    lonely = {k: v for k, v in json.loads(bucket(out, 64498).read_text())["64498"].items() if k != "ix_ids"}
    edit(ix1, lambda d: d["networks"].update({"64498": lonely}))
    assert found(out) == ["ix/1.json: networks has AS64498, which this file does not otherwise name"]


def test_a_member_with_no_network_record_needs_no_network_info(out):
    # AS64499 is a member of IX 2 and its network row is deleted: the export is valid as it is.
    assert "64499" not in json.loads((out / "v1" / "ix" / "2.json").read_text())["networks"]
    assert found(out) == []
    edit(out / "v1" / "ix" / "2.json", lambda d: d["networks"].update({"64499": d["networks"]["64496"]}))
    assert found(out) == ["ix/2.json: networks has AS64499, which has no network record"]


def test_a_facility_file_must_repeat_the_records_of_its_asns_exactly(out):
    edit(out / "v1" / "fac" / "100.json", lambda d: d["networks"].pop("64496"))
    assert found(out) == ["fac/100.json: networks has no entry for AS64496, which has a network record"]


def test_an_index_count_must_match_the_file_it_counts(out):
    edit(out / "v1" / "fac" / "index.json", lambda d: d[0].update(net_count=7))
    edit(out / "v1" / "ix" / "index.json", lambda d: d[1].update(net_count=9))
    assert found(out) == [
        "ix/index.json: gives 2 a net_count of 9, but ix/2.json has 2",
        "fac/index.json: gives 100 a net_count of 7, but fac/100.json has 2",
    ]


def test_where_a_network_is_must_agree_everywhere(out):
    membership = out / "v1" / "net" / "membership.json"
    whole = membership.read_text()
    edit(membership, lambda d: d.update({"64497": [1, 2]}))
    assert found(out) == ["net/membership.json: AS64497 is given [1, 2], but its record has [1]"]

    edit(membership, lambda d: d.pop("64497"))
    assert found(out) == ["net/membership.json: AS64497 is given None, but its record has [1]"]

    membership.write_text(whole)
    edit(membership, lambda d: d.update({"65000": [1]}))
    assert found(out) == ["net/membership.json: AS65000 has no network record"]

    membership.write_text(whole)
    edit(bucket(out, 64498), lambda d: d["64498"].update(ix_ids=[2]))
    assert found(out) == ["net/bucket/242.json: AS64498 has ix_ids [2], but the IX files list it on []"]


def test_one_broken_bucket_is_reported_once_not_for_every_file_that_names_its_networks(out):
    edit(bucket(out, 64496), lambda d: d["64496"].update(ix_ids="1,2"))
    assert [p.split(":")[0] for p in found(out)] == ["net/bucket/240.json"]


def test_main_stops_at_the_first_problem_unless_asked_for_all(out, capsys):
    (out / "v1" / "a.json").write_text("{}")
    (out / "v1" / "b.json").write_text("{}")
    assert validate.main(["--dir", str(out)]) == 1
    assert capsys.readouterr().err.count("no schema describes") == 1
    assert validate.main(["--dir", str(out), "--all"]) == 1
    assert capsys.readouterr().err.count("no schema describes") == 2


def test_main_needs_the_versioned_directory(tmp_path, capsys):
    assert validate.main(["--dir", str(tmp_path)]) == 1
    assert "no v1/ directory" in capsys.readouterr().err


def test_schemas_that_repeat_a_definition_agree():
    """Each schema file stands alone, so network info is defined in three of them. Keep them equal."""
    schema = {p.name.removesuffix(".schema.json"): json.loads(p.read_text()) for p in export.SCHEMA_DIR.iterdir()}
    network = schema["ix"]["$defs"]["network"]
    assert schema["fac"]["$defs"]["network"] == network
    record = schema["net-bucket"]["$defs"]["network_record"]
    assert {k: v for k, v in record["properties"].items() if k != "ix_ids"} == network["properties"]
    assert record["required"] == [*network["required"], "ix_ids"]
    # A facility is described the same way in an IX file, the facility index and a facility file.
    fac = schema["ix"]["$defs"]["facility"]["properties"]
    assert {k: v for k, v in schema["fac-index"]["items"]["properties"].items() if k != "net_count"} == fac
    assert {k: v for k, v in schema["fac"]["properties"].items() if k not in ("asns", "networks")} == fac


def test_a_network_count_below_zero_fails(out):
    # 0 is what tells a reader a facility has no file, so nothing else may stand for "none".
    edit(out / "v1" / "fac" / "index.json", lambda d: d[1].update(net_count=-1))
    assert found(out)[0].startswith("fac/index.json: at 1/net_count: ")
