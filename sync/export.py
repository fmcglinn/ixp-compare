#!/usr/bin/env python3
"""Export a local PeeringDB SQLite (django_peeringdb schema) to static JSON for the web app.

Output, all under <out>/v1/. The contract is the JSON Schema in schema/v1/, which is copied into
the export. validate.py checks every file against it. web/src/data/types.ts mirrors it by hand.
  meta.json               export time and data freshness
  ix/index.json           IX list for search and the picker
  ix/<id>.json            per-IX detail, members, prefixes, facilities, and its members' network info
  fac/index.json          every facility, with how many networks list it
  fac/<id>.json           one facility, the ASNs of the networks that list it, and their network info.
                          A facility no network lists has no file: its index entry says all there is
  net/bucket/<n>.json     every network by ASN, with the IXs it is on; n is the ASN modulo 256
  net/membership.json     ASN -> the IXs it is on, for networks on at least one
  schema/*.schema.json    the JSON Schema for each kind of file above

A file holds what one selection needs, so the site never downloads every network to show a few.
That is why network info is repeated in each IX and facility file that names the network.

Rules: values are copied from PeeringDB as-is, under PeeringDB's own field names. Empty strings
become null. Nothing is merged, guessed or derived beyond counting.
Rows with status 'deleted' are excluded. netixlan rows with status
'not-operational' are kept, and carry their status.

Usage: python3 -I export.py --db peeringdb.sqlite3 --out ../web/public/data
"""

from __future__ import annotations

import argparse
import json
import shutil
import sqlite3
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

LIVE = ("ok",)
NETIXLAN_LIVE = ("ok", "not-operational")

# The layout version. It is the directory the export is written under and meta.format_version.
# A change that breaks a consumer of these files needs a new one, written beside the old.
FORMAT_VERSION = 1
FORMAT_DIR = f"v{FORMAT_VERSION}"
SCHEMA_DIR = Path(__file__).resolve().parent / "schema" / FORMAT_DIR

# Networks are split across this many files by ASN modulo, so one network can be looked up
# without downloading them all. Part of the contract: a consumer computes the file from the ASN.
BUCKETS = 256


def s(v):
    """Normalise a text value: '' and whitespace become None."""
    if v is None:
        return None
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def b(v):
    return None if v is None else bool(v)


def ph(n: int) -> str:
    return ",".join("?" * n)


def build(conn: sqlite3.Connection) -> dict:
    conn.row_factory = sqlite3.Row
    q = conn.execute

    orgs = {r["id"]: s(r["name"]) for r in q("SELECT id, name FROM peeringdb_organization")}
    campuses = {
        r["id"]: s(r["name"])
        for r in q(f"SELECT id, name FROM peeringdb_campus WHERE status IN ({ph(len(LIVE))})", LIVE)
    }

    ixs = {
        r["id"]: r
        for r in q(f"SELECT * FROM peeringdb_ix WHERE status IN ({ph(len(LIVE))})", LIVE)
    }

    ixlans: dict[int, list] = defaultdict(list)  # ix_id -> ixlan rows
    ixlan_to_ix: dict[int, int] = {}
    for r in q(f"SELECT * FROM peeringdb_ixlan WHERE status IN ({ph(len(LIVE))})", LIVE):
        if r["ix_id"] in ixs:
            ixlans[r["ix_id"]].append(r)
            ixlan_to_ix[r["id"]] = r["ix_id"]

    prefixes: dict[int, list] = defaultdict(list)
    for r in q(
        f"SELECT ixlan_id, protocol, prefix FROM peeringdb_ixlan_prefix "
        f"WHERE status IN ({ph(len(LIVE))}) ORDER BY protocol, prefix",
        LIVE,
    ):
        ix_id = ixlan_to_ix.get(r["ixlan_id"])
        if ix_id is not None:
            prefixes[ix_id].append({"protocol": r["protocol"], "prefix": r["prefix"]})

    facs = {
        r["id"]: r
        for r in q(f"SELECT * FROM peeringdb_facility WHERE status IN ({ph(len(LIVE))})", LIVE)
    }

    def fac_entry(f) -> dict:
        return {
            "id": f["id"],
            "name": s(f["name"]),
            "city": s(f["city"]),
            "country": s(f["country"]),
            "campus_id": f["campus_id"],
            "campus": campuses.get(f["campus_id"]) if f["campus_id"] else None,
            "org": orgs.get(f["org_id"]),
        }

    ix_facs: dict[int, list] = defaultdict(list)
    for r in q(
        f"SELECT ix_id, fac_id FROM peeringdb_ix_facility WHERE status IN ({ph(len(LIVE))})", LIVE
    ):
        f = facs.get(r["fac_id"])
        if f is None or r["ix_id"] not in ixs:
            continue
        ix_facs[r["ix_id"]].append(fac_entry(f))

    nets = {
        r["asn"]: r
        for r in q(f"SELECT * FROM peeringdb_network WHERE status IN ({ph(len(LIVE))})", LIVE)
    }

    members: dict[int, list] = defaultdict(list)
    net_ixs: dict[int, set] = defaultdict(set)
    netixlan_count = 0
    for r in q(
        f"SELECT asn, ixlan_id, speed, ipaddr4, ipaddr6, is_rs_peer, operational, status "
        f"FROM peeringdb_network_ixlan WHERE status IN ({ph(len(NETIXLAN_LIVE))}) "
        f"ORDER BY asn, id",
        NETIXLAN_LIVE,
    ):
        ix_id = ixlan_to_ix.get(r["ixlan_id"])
        if ix_id is None:
            continue
        netixlan_count += 1
        members[ix_id].append(
            {
                "asn": r["asn"],
                "speed": r["speed"],
                "ipaddr4": s(r["ipaddr4"]),
                "ipaddr6": s(r["ipaddr6"]),
                "is_rs_peer": bool(r["is_rs_peer"]),
                "operational": bool(r["operational"]),
                "status": r["status"],
            }
        )
        net_ixs[r["asn"]].add(ix_id)

    # netfac has no asn column: the network is named by its PeeringDB id.
    net_asn = {n["id"]: asn for asn, n in nets.items()}
    fac_asns: dict[int, set] = defaultdict(set)
    netfac_count = 0
    for r in q(
        f"SELECT net_id, fac_id FROM peeringdb_network_facility WHERE status IN ({ph(len(LIVE))})",
        LIVE,
    ):
        asn = net_asn.get(r["net_id"])
        if asn is None or r["fac_id"] not in facs:
            continue
        netfac_count += 1
        fac_asns[r["fac_id"]].add(asn)

    def types_of(n) -> list[str]:
        raw = s(n["info_types"])
        if raw is None:
            return []
        return [t for t in (x.strip() for x in raw.split(",")) if t]

    def net_info(n) -> dict:
        return {
            "name": s(n["name"]),
            "info_types": types_of(n),
            "policy_general": s(n["policy_general"]),
            "info_scope": s(n["info_scope"]),
            "info_traffic": s(n["info_traffic"]),
        }

    def networks_for(asns) -> dict:
        """Network info for these ASNs, keyed by ASN. One with no live network row gets no entry."""
        return {str(asn): net_info(nets[asn]) for asn in sorted(set(asns)) if asn in nets}

    # The index has every live facility, including one no network lists, so a search for it finds
    # it. Only a facility with networks gets a file of its own: for the rest the file would repeat
    # the index entry and add two empty lists, and they are about a fifth of all facilities.
    fac_index = []
    fac_details = {}
    for fac_id, f in sorted(facs.items()):
        asns = sorted(fac_asns.get(fac_id, ()))
        fac_index.append({**fac_entry(f), "net_count": len(asns)})
        if asns:
            fac_details[fac_id] = {**fac_entry(f), "asns": asns, "networks": networks_for(asns)}

    # Every bucket is written, even an empty one, so looking up an ASN PeeringDB does not have
    # finds its file and no entry, not a missing file.
    buckets: dict[int, dict] = {i: {} for i in range(BUCKETS)}
    membership = {}
    for asn, n in sorted(nets.items()):
        ix_ids = sorted(net_ixs.get(asn, ()))
        buckets[asn % BUCKETS][str(asn)] = {**net_info(n), "ix_ids": ix_ids}
        if ix_ids:
            membership[str(asn)] = ix_ids

    index = []
    details = {}
    for ix_id, r in sorted(ixs.items()):
        facs_for = sorted(ix_facs.get(ix_id, []), key=lambda f: (f["name"] or "", f["id"]))
        mem = members.get(ix_id, [])
        index.append(
            {
                "id": ix_id,
                "name": s(r["name"]),
                "name_long": s(r["name_long"]),
                "city": s(r["city"]),
                "country": s(r["country"]),
                "region_continent": s(r["region_continent"]),
                "campus_ids": sorted({f["campus_id"] for f in facs_for if f["campus_id"]}),
                "net_count": len({m["asn"] for m in mem}),
            }
        )
        details[ix_id] = {
            "id": ix_id,
            "name": s(r["name"]),
            "name_long": s(r["name_long"]),
            "city": s(r["city"]),
            "country": s(r["country"]),
            "region_continent": s(r["region_continent"]),
            "media": s(r["media"]),
            "website": s(r["website"]),
            "url_stats": s(r["url_stats"]),
            "service_level": s(r["service_level"]),
            "terms": s(r["terms"]),
            "proto_unicast": b(r["proto_unicast"]),
            "proto_multicast": b(r["proto_multicast"]),
            "proto_ipv6": b(r["proto_ipv6"]),
            "org": orgs.get(r["org_id"]),
            "created": s(str(r["created"])) if r["created"] else None,
            "updated": s(str(r["updated"])) if r["updated"] else None,
            "ixlans": [
                {
                    "id": l["id"],
                    "name": s(l["name"]),
                    "mtu": l["mtu"],
                    "dot1q_support": b(l["dot1q_support"]),
                    "rs_asn": l["rs_asn"] or None,
                    "arp_sponge": s(l["arp_sponge"]),
                    "ixf_ixp_member_list_url_visible": s(l["ixf_ixp_member_list_url_visible"]),
                }
                for l in sorted(ixlans.get(ix_id, []), key=lambda l: l["id"])
            ],
            "prefixes": prefixes.get(ix_id, []),
            "facilities": facs_for,
            "members": mem,
            "networks": networks_for(m["asn"] for m in mem),
        }

    data_updated = q(
        "SELECT max(u) FROM (SELECT max(updated) u FROM peeringdb_ix "
        "UNION ALL SELECT max(updated) FROM peeringdb_network "
        "UNION ALL SELECT max(updated) FROM peeringdb_network_ixlan "
        "UNION ALL SELECT max(updated) FROM peeringdb_network_facility "
        "UNION ALL SELECT max(updated) FROM peeringdb_facility)"
    ).fetchone()[0]

    meta = {
        "format_version": FORMAT_VERSION,
        "exported_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "data_updated": str(data_updated) if data_updated else None,
        "counts": {
            "ix": len(ixs),
            "net": len(nets),
            "netixlan": netixlan_count,
            "fac": len(facs),
            "netfac": netfac_count,
        },
    }
    return {
        "meta": meta,
        "ix_index": index,
        "ix": details,
        "fac_index": fac_index,
        "fac": fac_details,
        "buckets": buckets,
        "membership": membership,
    }


def dump(path: Path, obj) -> None:
    path.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


def write(out: Path, data: dict) -> None:
    """Build the whole export beside `out`, then put it in place. Whatever `out` held is removed."""
    tmp = out.with_name(out.name + ".tmp")
    if tmp.exists():
        shutil.rmtree(tmp)
    root = tmp / FORMAT_DIR
    for sub in ("ix", "fac", "net/bucket"):
        (root / sub).mkdir(parents=True)
    dump(root / "meta.json", data["meta"])
    dump(root / "ix" / "index.json", data["ix_index"])
    for ix_id, d in data["ix"].items():
        dump(root / "ix" / f"{ix_id}.json", d)
    dump(root / "fac" / "index.json", data["fac_index"])
    for fac_id, d in data["fac"].items():
        dump(root / "fac" / f"{fac_id}.json", d)
    for n, bucket in data["buckets"].items():
        dump(root / "net" / "bucket" / f"{n}.json", bucket)
    dump(root / "net" / "membership.json", data["membership"])
    shutil.copytree(SCHEMA_DIR, root / "schema")
    if out.exists():
        shutil.rmtree(out)
    tmp.rename(out)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--db", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    a = ap.parse_args(argv)
    if not a.db.exists():
        print(f"database not found: {a.db}", file=sys.stderr)
        return 1
    # as_uri() percent-encodes the path. Written in as it is, a ? or # in it would be read as the
    # start of the options or the end of the path: another file would be opened, not read-only.
    conn = sqlite3.connect(f"{a.db.resolve().as_uri()}?mode=ro", uri=True)
    try:
        data = build(conn)
    finally:
        conn.close()
    write(a.out, data)
    m = data["meta"]["counts"]
    print(
        f"exported {m['ix']} ix, {m['net']} net, {m['netixlan']} netixlan, {m['fac']} fac, "
        f"{m['netfac']} netfac -> {a.out}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
