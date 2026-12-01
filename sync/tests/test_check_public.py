"""check_public tests against a tiny hand-built SQLite holding the two tables the check reads."""

import shutil
import sqlite3
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import check_public  # noqa: E402

SCHEMA = """
CREATE TABLE peeringdb_network_contact (id INTEGER PRIMARY KEY, status TEXT, visible TEXT, email TEXT);
CREATE TABLE peeringdb_ixlan (id INTEGER PRIMARY KEY, status TEXT,
  ixf_ixp_member_list_url TEXT, ixf_ixp_member_list_url_visible TEXT);
"""


@pytest.fixture
def db(tmp_path):
    """A database as an anonymous sync leaves it: restricted rows exist, but carry no data."""
    path = tmp_path / "pdb.sqlite3"
    c = sqlite3.connect(path)
    c.executescript(SCHEMA)
    c.executemany("INSERT INTO peeringdb_network_contact VALUES (?,?,?,?)", [
        (1, "ok", "Public", "noc@example.net"),
        (2, "deleted", "Public", "old@example.net"),
    ])
    c.executemany("INSERT INTO peeringdb_ixlan VALUES (?,?,?,?)", [
        (10, "ok", "https://ix.example.net/members.json", "Public"),
        (20, "ok", "", "Users"),
        (30, "ok", None, "Private"),
    ])
    c.commit()
    c.close()
    return path


def run(path, sql=None):
    if sql:
        c = sqlite3.connect(path)
        c.executescript(sql)
        c.close()
    return check_public.main(["--db", str(path)])


def test_public_only_database_passes(db, capsys):
    assert run(db) == 0
    assert "public data only" in capsys.readouterr().out


@pytest.mark.parametrize("visible", ["Users", "Private"])
def test_restricted_contact_fails(db, capsys, visible):
    assert run(db, f"INSERT INTO peeringdb_network_contact VALUES (3,'ok','{visible}','x@example.net')") == 1
    assert "network contacts not marked Public: 1" in capsys.readouterr().err


def test_deleted_restricted_contact_still_fails(db):
    # A deleted row is still in the file.
    assert run(db, "INSERT INTO peeringdb_network_contact VALUES (3,'deleted','Users','x@example.net')") == 1


def test_contact_with_no_visibility_fails(db):
    assert run(db, "INSERT INTO peeringdb_network_contact VALUES (3,'ok',NULL,'x@example.net')") == 1


@pytest.mark.parametrize("visible", ["Users", "Private"])
def test_restricted_member_list_url_fails(db, capsys, visible):
    sql = f"INSERT INTO peeringdb_ixlan VALUES (40,'ok','https://ix.example.net/private.json','{visible}')"
    assert run(db, sql) == 1
    assert "IX-F member list URLs not marked Public: 1" in capsys.readouterr().err


def test_unknown_visibility_column_fails(db, capsys):
    assert run(db, "ALTER TABLE peeringdb_ixlan ADD COLUMN new_thing_visible TEXT") == 1
    assert "not covered by this check: peeringdb_ixlan.new_thing_visible" in capsys.readouterr().err


def test_missing_visibility_column_fails(db, capsys):
    assert run(db, "ALTER TABLE peeringdb_network_contact DROP COLUMN visible") == 1
    assert "visibility column missing: peeringdb_network_contact.visible" in capsys.readouterr().err


def test_missing_database_fails(tmp_path):
    assert check_public.main(["--db", str(tmp_path / "absent.sqlite3")]) == 1


def test_checks_the_file_named_even_when_its_name_has_uri_characters(db, tmp_path):
    # In a SQLite file: address, ? starts the options and # ends the path. Written in unencoded,
    # this name would open the clean pdb.sqlite3 beside it and pass.
    odd = tmp_path / "pdb.sqlite3?x#y"
    shutil.copy(db, odd)
    assert run(odd, "INSERT INTO peeringdb_network_contact VALUES (3,'ok','Users','x@example.net')") == 1
    assert run(db) == 0
