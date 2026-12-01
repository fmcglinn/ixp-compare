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
    assert [i["id"] for i in data["index"]] == [1, 2]
    assert 3 not in data["details"]


def test_members_keep_every_port_and_flags(data):
    m = data["details"][1]["members"]
    assert [x["asn"] for x in m] == [64496, 64496, 64497]
    assert m[0] == {"asn": 64496, "speed": 100000, "v4": "192.0.2.1", "v6": "2001:db8::1", "rs": True, "op": True}
    assert m[1]["v6"] is None
    # status not-operational is kept but op is false
    assert m[2]["op"] is False


def test_deleted_netixlan_and_deleted_ix_rows_dropped(data):
    assert [x["asn"] for x in data["details"][2]["members"]] == [64496]
    assert data["meta"]["counts"]["netixlan"] == 4


def test_empty_strings_become_null(data):
    d = data["details"][2]["members"][0]
    assert d["v4"] is None and d["v6"] is None
    assert data["details"][1]["name_long"] is None
    assert data["details"][1]["ixlans"][0]["name"] is None


def test_contact_emails_are_not_exported(data):
    # The site shows no contact addresses, so none are published.
    for detail in data["details"].values():
        assert not [k for k in detail if "email" in k]


def test_net_types_are_split_not_guessed(data):
    assert data["nets"]["64496"]["t"] == ["NSP", "Cable/DSL/ISP"]
    assert data["nets"]["64497"]["t"] == []
    assert data["nets"]["64497"]["p"] is None
    assert data["nets"]["64497"]["s"] is None


def test_net_ix_lists_only_live_ixs(data):
    assert data["nets"]["64496"]["ix"] == [1, 2]
    assert data["nets"]["64497"]["ix"] == [1]
    assert data["nets"]["64498"]["ix"] == []


def test_index_counts_and_campus(data):
    a = data["index"][0]
    assert a["net_count"] == 2
    assert a["campus_ids"] == [7]


def test_facilities_sorted_deleted_dropped_campus_named(data):
    f1 = data["details"][1]["facilities"]
    assert [f["name"] for f in f1] == ["Fac A", "Fac Z"]
    assert f1[1]["campus"] == "Campus Seven" and f1[0]["campus"] is None
    assert [f["id"] for f in data["details"][2]["facilities"]] == [100]


def test_facs_list_live_networks_by_asn(data):
    facs = {f["id"]: f for f in data["facs"]}
    assert sorted(facs) == [100, 101]  # the deleted facility is dropped
    assert facs[100]["asns"] == [64496, 64497]
    assert facs[100]["campus"] == "Campus Seven" and facs[100]["org"] == "Org One"
    # a facility no network lists is still exported
    assert facs[101]["asns"] == []
    assert data["meta"]["counts"]["netfac"] == 2


def test_prefixes_and_ixlan(data):
    d = data["details"][1]
    assert [p["prefix"] for p in d["prefixes"]] == ["192.0.2.0/24", "2001:db8::/64"]
    assert d["ixlans"][0]["rs_asn"] is None  # 0 in PeeringDB means not set
    assert data["details"][2]["ixlans"][0]["rs_asn"] == 64500


def test_meta_freshness(data):
    assert data["meta"]["data_updated"] == "2026-11-04"


def test_write_round_trip(tmp_path, data):
    out = tmp_path / "out"
    export.write(out, data)
    assert json.loads((out / "ix" / "1.json").read_text())["name"] == "IX-A"
    assert json.loads((out / "facs.json").read_text())[0]["asns"] == [64496, 64497]
    assert sorted(p.name for p in out.iterdir()) == ["facs.json", "index.json", "ix", "meta.json", "nets.json"]


def test_reads_the_database_named_even_when_its_name_has_uri_characters(db, tmp_path):
    # ? and # mean something in a SQLite file: address, so the path has to be encoded.
    odd = tmp_path / "other" / "pdb 100%?x#y.sqlite3"
    odd.parent.mkdir()
    shutil.move(db, odd)
    out = tmp_path / "out"
    assert export.main(["--db", str(odd), "--out", str(out)]) == 0
    assert json.loads((out / "ix" / "1.json").read_text())["name"] == "IX-A"
