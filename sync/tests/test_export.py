"""Exporter tests against a tiny hand-built SQLite holding the django_peeringdb columns we read."""

import json
import shutil
import sqlite3
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import export  # noqa: E402

SCHEMA = """
CREATE TABLE peeringdb_organization (id INTEGER PRIMARY KEY, status TEXT, name TEXT);
CREATE TABLE peeringdb_campus (id INTEGER PRIMARY KEY, status TEXT, name TEXT);
CREATE TABLE peeringdb_ix (id INTEGER PRIMARY KEY, status TEXT, created TEXT, updated TEXT,
  name TEXT, name_long TEXT, city TEXT, country TEXT, region_continent TEXT, media TEXT,
  website TEXT, url_stats TEXT, tech_email TEXT, policy_email TEXT, sales_email TEXT,
  service_level TEXT, terms TEXT, proto_unicast INT, proto_multicast INT, proto_ipv6 INT, org_id INT);
CREATE TABLE peeringdb_ixlan (id INTEGER PRIMARY KEY, status TEXT, name TEXT, mtu INT,
  dot1q_support INT, rs_asn INT, arp_sponge TEXT, ix_id INT, ixf_ixp_member_list_url_visible TEXT);
CREATE TABLE peeringdb_ixlan_prefix (id INTEGER PRIMARY KEY, status TEXT, protocol TEXT, prefix TEXT, ixlan_id INT);
CREATE TABLE peeringdb_facility (id INTEGER PRIMARY KEY, status TEXT, updated TEXT, name TEXT,
  city TEXT, country TEXT, campus_id INT, org_id INT);
CREATE TABLE peeringdb_ix_facility (id INTEGER PRIMARY KEY, status TEXT, ix_id INT, fac_id INT);
CREATE TABLE peeringdb_network (id INTEGER PRIMARY KEY, status TEXT, updated TEXT, asn INT, name TEXT,
  info_types TEXT, policy_general TEXT, info_scope TEXT, info_traffic TEXT);
CREATE TABLE peeringdb_network_ixlan (id INTEGER PRIMARY KEY, status TEXT, updated TEXT, asn INT,
  ixlan_id INT, speed INT, ipaddr4 TEXT, ipaddr6 TEXT, is_rs_peer INT, operational INT);
CREATE TABLE peeringdb_network_facility (id INTEGER PRIMARY KEY, status TEXT, updated TEXT,
  net_id INT, fac_id INT);
"""


def ix(id, name, city="Metro", status="ok"):
    return (id, status, "2020-01-01", "2026-01-01", name, "", city, "XX", "Europe", "Ethernet",
            "", None, "", "", "", "", "", 1, 0, 1, 1)


@pytest.fixture
def db(tmp_path):
    path = tmp_path / "pdb.sqlite3"
    c = sqlite3.connect(path)
    c.executescript(SCHEMA)
    c.execute("INSERT INTO peeringdb_organization VALUES (1,'ok','Org One')")
    c.execute("INSERT INTO peeringdb_campus VALUES (7,'ok','Campus Seven')")
    c.executemany("INSERT INTO peeringdb_ix VALUES (" + ",".join("?" * 21) + ")",
                  [ix(1, "IX-A"), ix(2, "IX-B"), ix(3, "IX-Gone", status="deleted")])
    c.executemany("INSERT INTO peeringdb_ixlan VALUES (?,?,?,?,?,?,?,?,?)", [
        (10, "ok", "", 9000, 1, 0, None, 1, "Public"),
        (20, "ok", None, 1500, 0, 64500, "", 2, None),
        (30, "ok", None, 1500, 0, 0, None, 3, None),
    ])
    c.executemany("INSERT INTO peeringdb_ixlan_prefix VALUES (?,?,?,?,?)", [
        (1, "ok", "IPv6", "2001:db8::/64", 10),
        (2, "ok", "IPv4", "192.0.2.0/24", 10),
        (3, "deleted", "IPv4", "198.51.100.0/24", 10),
    ])
    c.executemany("INSERT INTO peeringdb_facility VALUES (?,?,?,?,?,?,?,?)", [
        (100, "ok", "2026-02-01", "Fac Z", "Metro", "XX", 7, 1),
        (101, "ok", "2026-02-01", "Fac A", "Metro", "XX", None, 1),
        (102, "deleted", "2026-02-01", "Fac Dead", "Metro", "XX", None, 1),
    ])
    c.executemany("INSERT INTO peeringdb_ix_facility VALUES (?,?,?,?)", [
        (1, "ok", 1, 100), (2, "ok", 1, 101), (3, "ok", 2, 100), (4, "ok", 2, 102),
    ])
    c.executemany("INSERT INTO peeringdb_network VALUES (?,?,?,?,?,?,?,?,?)", [
        (1, "ok", "2026-03-01", 64496, "Net One", "NSP,Cable/DSL/ISP", "Open", "Global", "1-5Tbps"),
        (2, "ok", "2026-03-01", 64497, "Net Two", "", "", None, None),
        (3, "ok", "2026-03-01", 64498, "Net Lonely", "Content", "Selective", "", ""),
        (4, "deleted", "2026-03-01", 64499, "Net Gone", "", "", "", ""),
    ])
    c.executemany("INSERT INTO peeringdb_network_facility VALUES (?,?,?,?,?)", [
        (1, "ok", "2026-05-01", 2, 100),       # inserted before the lower ASN: output must sort
        (2, "ok", "2026-05-01", 1, 100),
        (3, "deleted", "2026-05-01", 3, 100),  # deleted row
        (4, "ok", "2026-05-01", 1, 102),       # deleted facility
        (5, "ok", "2026-05-01", 4, 100),       # deleted network
    ])
    c.executemany("INSERT INTO peeringdb_network_ixlan VALUES (?,?,?,?,?,?,?,?,?,?)", [
        (1, "ok", "2026-04-01", 64496, 10, 100000, "192.0.2.1", "2001:db8::1", 1, 1),
        (2, "ok", "2026-04-01", 64496, 10, 100000, "192.0.2.2", None, 1, 1),
        (3, "ok", "2026-11-04", 64496, 20, 10000, "", "", 0, 1),
        (4, "not-operational", "2026-04-01", 64497, 10, 10000, None, None, 0, 0),
        (5, "deleted", "2026-04-01", 64497, 20, 10000, None, None, 0, 1),
        (6, "ok", "2026-04-01", 64497, 30, 10000, None, None, 0, 1),
        (7, "ok", "2026-04-01", 64499, 20, 1000, None, None, 0, 1),  # its network row is deleted
    ])
    c.commit()
    c.close()
    return path


@pytest.fixture
def data(db):
    c = sqlite3.connect(db)
    try:
        return export.build(c)
    finally:
        c.close()


def test_deleted_ix_excluded(data):
    assert [i["id"] for i in data["ix_index"]] == [1, 2]
    assert 3 not in data["ix"]


def test_members_keep_every_port_under_peeringdb_names(data):
    m = data["ix"][1]["members"]
    assert [x["asn"] for x in m] == [64496, 64496, 64497]
    assert m[0] == {
        "asn": 64496, "speed": 100000, "ipaddr4": "192.0.2.1", "ipaddr6": "2001:db8::1",
        "is_rs_peer": True, "operational": True, "status": "ok",
    }
    assert m[1]["ipaddr6"] is None
    # A not-operational row is kept, with both fields as PeeringDB states them.
    assert (m[2]["operational"], m[2]["status"]) == (False, "not-operational")


def test_deleted_netixlan_and_deleted_ix_rows_dropped(data):
    assert [x["asn"] for x in data["ix"][2]["members"]] == [64496, 64499]
    assert data["meta"]["counts"]["netixlan"] == 5


def test_empty_strings_become_null(data):
    d = data["ix"][2]["members"][0]
    assert d["ipaddr4"] is None and d["ipaddr6"] is None
    assert data["ix"][1]["name_long"] is None
    assert data["ix"][1]["ixlans"][0]["name"] is None


def test_contact_emails_are_not_exported(data):
    # The site shows no contact addresses, so none are published.
    for detail in data["ix"].values():
        assert not [k for k in detail if "email" in k]


def networks(data) -> dict:
    """Every network record, out of its bucket."""
    return {asn: rec for bucket in data["buckets"].values() for asn, rec in bucket.items()}


def test_net_types_are_split_not_guessed(data):
    nets = networks(data)
    assert nets["64496"]["info_types"] == ["NSP", "Cable/DSL/ISP"]
    assert nets["64497"]["info_types"] == []
    assert nets["64497"]["policy_general"] is None
    assert nets["64497"]["info_scope"] is None


def test_net_ix_lists_only_live_ixs(data):
    nets = networks(data)
    assert nets["64496"]["ix_ids"] == [1, 2]
    assert nets["64497"]["ix_ids"] == [1]
    assert nets["64498"]["ix_ids"] == []


def test_every_live_network_is_in_the_bucket_for_its_asn(data):
    assert sorted(data["buckets"]) == list(range(export.BUCKETS))  # empty buckets are written too
    found = {asn: n for n, bucket in data["buckets"].items() for asn in bucket}
    assert sorted(found) == ["64496", "64497", "64498"]  # the deleted network is in none
    for asn, n in found.items():
        assert n == int(asn) % export.BUCKETS
    assert sum(len(b) for b in data["buckets"].values()) == len(found)  # each in exactly one


def test_membership_is_the_networks_that_are_on_an_ix(data):
    assert data["membership"] == {"64496": [1, 2], "64497": [1]}
    assert data["membership"] == {a: r["ix_ids"] for a, r in networks(data).items() if r["ix_ids"]}


def test_ix_carries_network_info_for_its_members(data):
    nets = networks(data)
    one = data["ix"][1]["networks"]
    assert sorted(one) == ["64496", "64497"]
    assert one["64496"] == {
        "name": "Net One", "info_types": ["NSP", "Cable/DSL/ISP"], "policy_general": "Open",
        "info_scope": "Global", "info_traffic": "1-5Tbps",
    }
    # The same values as the bucket record, without the IX list.
    for ix in data["ix"].values():
        for asn, info in ix["networks"].items():
            assert {**info, "ix_ids": nets[asn]["ix_ids"]} == nets[asn]
    # AS64499 has a port on IX 2, but its network row is deleted: a member with no network info.
    assert sorted(data["ix"][2]["networks"]) == ["64496"]


def test_index_counts_and_campus(data):
    a = data["ix_index"][0]
    assert a["net_count"] == 2
    assert a["campus_ids"] == [7]
    assert a["region_continent"] == "Europe"


def test_facilities_sorted_deleted_dropped_campus_named(data):
    f1 = data["ix"][1]["facilities"]
    assert [f["name"] for f in f1] == ["Fac A", "Fac Z"]
    assert f1[1]["campus"] == "Campus Seven" and f1[0]["campus"] is None
    assert [f["id"] for f in data["ix"][2]["facilities"]] == [100]


def test_facs_list_live_networks_by_asn(data):
    facs = data["fac"]
    assert sorted(facs) == [100]  # the deleted facility is dropped
    assert facs[100]["asns"] == [64496, 64497]
    assert sorted(facs[100]["networks"]) == ["64496", "64497"]
    assert facs[100]["networks"]["64497"]["name"] == "Net Two"
    assert facs[100]["campus"] == "Campus Seven" and facs[100]["org"] == "Org One"
    # a facility no network lists gets no file: the index entry says all there is
    assert 101 not in facs
    assert [f["net_count"] for f in data["fac_index"] if f["id"] == 101] == [0]
    assert data["meta"]["counts"]["netfac"] == 2


def test_fac_index_counts_the_networks_and_holds_no_asn_list(data):
    index = data["fac_index"]
    assert [(f["id"], f["net_count"]) for f in index] == [(100, 2), (101, 0)]
    assert sorted(data["fac"]) == [f["id"] for f in index if f["net_count"]]
    for entry in index:
        if entry["id"] not in data["fac"]:
            continue
        detail = data["fac"][entry["id"]]
        assert entry["net_count"] == len(detail["asns"])
        assert entry == {**{k: v for k, v in detail.items() if k not in ("asns", "networks")},
                         "net_count": entry["net_count"]}


def test_prefixes_and_ixlan(data):
    d = data["ix"][1]
    assert [p["prefix"] for p in d["prefixes"]] == ["192.0.2.0/24", "2001:db8::/64"]
    assert d["ixlans"][0]["rs_asn"] is None  # 0 in PeeringDB means not set
    assert data["ix"][2]["ixlans"][0]["rs_asn"] == 64500


def test_meta_freshness_and_format(data):
    assert data["meta"]["data_updated"] == "2026-11-04"
    assert data["meta"]["format_version"] == 1


def files(root: Path) -> list[str]:
    return sorted(p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file())


def test_write_round_trip(tmp_path, data):
    out = tmp_path / "out"
    export.write(out, data)
    v1 = out / "v1"
    assert [p.name for p in out.iterdir()] == ["v1"]
    assert json.loads((v1 / "ix" / "1.json").read_text())["name"] == "IX-A"
    assert json.loads((v1 / "fac" / "100.json").read_text())["asns"] == [64496, 64497]
    assert json.loads((v1 / "net" / "membership.json").read_text()) == data["membership"]
    assert json.loads((v1 / "net" / "bucket" / f"{64496 % 256}.json").read_text())["64496"]["name"] == "Net One"
    schemas = sorted(p.name for p in export.SCHEMA_DIR.iterdir())
    assert files(v1) == sorted(
        ["meta.json", "ix/index.json", "ix/1.json", "ix/2.json", "fac/index.json", "fac/100.json",
         "net/membership.json"]
        + [f"net/bucket/{n}.json" for n in range(256)]
        + [f"schema/{name}" for name in schemas]
    )
    # The schema is published as it is in the repo.
    for name in schemas:
        assert (v1 / "schema" / name).read_bytes() == (export.SCHEMA_DIR / name).read_bytes()


def test_write_replaces_whatever_the_directory_held(tmp_path, data):
    out = tmp_path / "out"
    out.mkdir()
    (out / "nets.json").write_text("{}")
    export.write(out, data)
    assert [p.name for p in out.iterdir()] == ["v1"]


def test_reads_the_database_named_even_when_its_name_has_uri_characters(db, tmp_path):
    # ? and # mean something in a SQLite file: address, so the path has to be encoded.
    odd = tmp_path / "other" / "pdb 100%?x#y.sqlite3"
    odd.parent.mkdir()
    shutil.move(db, odd)
    out = tmp_path / "out"
    assert export.main(["--db", str(odd), "--out", str(out)]) == 0
    assert json.loads((out / "v1" / "ix" / "1.json").read_text())["name"] == "IX-A"
