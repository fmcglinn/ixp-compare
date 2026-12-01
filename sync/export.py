#!/usr/bin/env python3
"""Export a local PeeringDB SQLite (django_peeringdb schema) to static JSON for the web app.

Output (see web/src/data/types.ts for the contract):
  <out>/index.json       IX list for search and the picker
  <out>/nets.json        per-ASN network info and the IXs it is on
  <out>/ix/<id>.json     per-IX detail, members, prefixes and facilities
  <out>/facs.json        every facility and the ASNs of the networks that list it
  <out>/meta.json        export time and data freshness

Rules: values are copied from PeeringDB as-is. Empty strings become null.
Nothing is merged, guessed or derived beyond counting.
Rows with status 'deleted' are excluded. netixlan rows with status
'not-operational' are kept, with op=false.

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
                "v4": s(r["ipaddr4"]),
                "v6": s(r["ipaddr6"]),
                "rs": bool(r["is_rs_peer"]),
                "op": bool(r["operational"]) and r["status"] == "ok",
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

    # Every live facility, including one no network lists, so a search for it finds it.
    facs_out = [
        {**fac_entry(f), "asns": sorted(fac_asns.get(fac_id, ()))} for fac_id, f in sorted(facs.items())
    ]

    def types_of(n) -> list[str]:
        raw = s(n["info_types"])
        if raw is None:
            return []
        return [t for t in (x.strip() for x in raw.split(",")) if t]

    nets_out = {
        str(asn): {
            "n": s(n["name"]),
            "t": types_of(n),
            "p": s(n["policy_general"]),
            "s": s(n["info_scope"]),
            "tr": s(n["info_traffic"]),
            "ix": sorted(net_ixs.get(asn, ())),
        }
        for asn, n in sorted(nets.items())
    }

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
                "region": s(r["region_continent"]),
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
            "region": s(r["region_continent"]),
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
        }

    data_updated = q(
        "SELECT max(u) FROM (SELECT max(updated) u FROM peeringdb_ix "
        "UNION ALL SELECT max(updated) FROM peeringdb_network "
        "UNION ALL SELECT max(updated) FROM peeringdb_network_ixlan "
        "UNION ALL SELECT max(updated) FROM peeringdb_network_facility "
        "UNION ALL SELECT max(updated) FROM peeringdb_facility)"
    ).fetchone()[0]

    meta = {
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
    return {"index": index, "nets": nets_out, "facs": facs_out, "details": details, "meta": meta}


def dump(path: Path, obj) -> None:
    path.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


def write(out: Path, data: dict) -> None:
    tmp = out.with_name(out.name + ".tmp")
    if tmp.exists():
        shutil.rmtree(tmp)
    (tmp / "ix").mkdir(parents=True)
    dump(tmp / "index.json", data["index"])
    dump(tmp / "nets.json", data["nets"])
    dump(tmp / "facs.json", data["facs"])
    dump(tmp / "meta.json", data["meta"])
    for ix_id, d in data["details"].items():
        dump(tmp / "ix" / f"{ix_id}.json", d)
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
