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


def test_a_missing_or_broken_schema_fails(out):
    (out / "v1" / "schema" / "meta.schema.json").unlink()
    (out / "v1" / "schema" / "fac.schema.json").write_text('{"type": "no-such-type"}')
    got = found(out)
    assert "schema/meta.schema.json: missing" in got
    assert any(p.startswith("schema/fac.schema.json: not a valid JSON Schema") for p in got)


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
