#!/usr/bin/env python3
"""Check an export against its JSON Schema, so a file that breaks the contract is never deployed.

The schema used is the copy inside the export (<dir>/v1/schema/), which is the copy that gets
published: what a consumer is told is what was checked.

It fails when:
  - a schema file is not itself valid JSON Schema, or one of the expected schemas is missing
  - a file does not match the schema for its kind
  - a file is of no known kind, so nothing describes it
  - a file every export must have is missing, among them all 256 network buckets
  - an index lists an IX, or a facility with networks, that has no file of its own, or a file is
    not in its index, or the index gives it a different network count
  - a facility the index gives no networks has a file: it must have none
  - a network is in a bucket other than the one for its ASN
  - an IX or facility file's network info is not exactly the bucket records of the ASNs it names
  - a network's record, the membership map and the IX files disagree on which IXs it is on

Usage: python3 -I validate.py --dir web/public/data
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator
from jsonschema.exceptions import SchemaError

# Both are fixed by export.py, which a test holds this file to. They are repeated because the
# scripts run with python -I, which keeps a script from importing its neighbours.
FORMAT_DIR = "v1"
BUCKETS = 256

# A file's kind is its path with an all-digit name replaced by <n>. Kind -> schema name.
KINDS = {
    "meta.json": "meta",
    "ix/index.json": "ix-index",
    "ix/<n>.json": "ix",
    "fac/index.json": "fac-index",
    "fac/<n>.json": "fac",
    "net/bucket/<n>.json": "net-bucket",
    "net/membership.json": "net-membership",
}
ALWAYS = ["meta.json", "ix/index.json", "fac/index.json", "net/membership.json"] + [
    f"net/bucket/{n}.json" for n in range(BUCKETS)
]


def kind_of(rel: Path) -> str:
    name = "<n>" + rel.suffix if rel.stem.isdigit() else rel.name
    return "/".join([*rel.parts[:-1], name])


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def where(error) -> str:
    """The place in the file an error is about, as a path: members/3/speed."""
    return "/".join(str(p) for p in error.absolute_path) or "(the top level)"


def info_of(record: dict) -> dict:
    """A bucket record without its IX list: what an IX or facility file repeats about a network."""
    return {k: v for k, v in record.items() if k != "ix_ids"}


def problems(root: Path):
    """Yield every problem found under root (<dir>/v1), as text. A sound export yields none."""
    found = 0

    def problem(text: str, bucket: bool = False) -> str:
        nonlocal found, have_records
        found += 1
        if bucket:
            have_records = False
        return text

    schema_dir = root / "schema"
    validators: dict[str, Draft202012Validator] = {}
    for name in sorted(set(KINDS.values())):
        path = schema_dir / f"{name}.schema.json"
        if not path.is_file():
            yield problem(f"schema/{path.name}: missing")
            continue
        try:
            schema = load(path)
            Draft202012Validator.check_schema(schema)
        except (ValueError, SchemaError) as e:
            yield problem(f"schema/{path.name}: not a valid JSON Schema: {str(e).splitlines()[0]}")
            continue
        validators[name] = Draft202012Validator(schema)

    # What the files say about each other, gathered as they are read. The schema checks one file
    # at a time, and the site also relies on the files agreeing: a network's info is repeated in
    # every IX and facility file that names it, and an ASN is looked up in one bucket only.
    records: dict[int, dict] = {}  # ASN -> its bucket record
    membership: dict | None = None
    index: dict[str, dict[int, int]] = {}  # "ix" or "fac" -> id -> the net_count its index gives
    counted: dict[str, dict[int, int]] = {"ix": {}, "fac": {}}  # the same, from each file itself
    on_ix: dict[int, set[int]] = {}  # ASN -> the IXs whose files list it as a member
    # With a bucket missing or wrong the records are incomplete, and checking other files against
    # them would report every network that bucket should have held.
    have_records = all((root / "net" / "bucket" / f"{n}.json").is_file() for n in range(BUCKETS))

    def repeats_records(rel: str, asns: set[int], networks: dict):
        """A file's `networks` must be the bucket records of its own ASNs, no more and no fewer."""
        if not have_records:
            return
        for asn in sorted(asns):
            if asn in records and str(asn) not in networks:
                yield problem(f"{rel}: networks has no entry for AS{asn}, which has a network record")
        for key, info in networks.items():
            asn = int(key)
            if asn not in asns:
                yield problem(f"{rel}: networks has AS{asn}, which this file does not otherwise name")
            elif asn not in records:
                yield problem(f"{rel}: networks has AS{asn}, which has no network record")
            elif info != info_of(records[asn]):
                yield problem(f"{rel}: network info for AS{asn} differs from its bucket record")

    # Buckets first: the IX and facility files are checked against the records in them.
    paths = sorted((p for p in root.rglob("*") if p.is_file()), key=lambda p: (p.parent.name != "bucket", p))
    seen: set[str] = set()
    for path in paths:
        rel_path = path.relative_to(root)
        rel = rel_path.as_posix()
        if rel_path.parts[0] == "schema":
            continue
        seen.add(rel)
        kind = kind_of(rel_path)
        in_bucket = kind == "net/bucket/<n>.json"
        schema_name = KINDS.get(kind)
        if schema_name is None:
            yield problem(f"{rel}: no schema describes this file")
            continue
        if schema_name not in validators:
            continue  # already reported above
        try:
            doc = load(path)
        except ValueError as e:
            yield problem(f"{rel}: not JSON: {e}", in_bucket)
            continue
        error = next(iter(validators[schema_name].iter_errors(doc)), None)
        if error is not None:
            yield problem(f"{rel}: at {where(error)}: {error.message[:300]}", in_bucket)
            continue

        if in_bucket:
            n = int(rel_path.stem)
            if n >= BUCKETS:
                yield problem(f"{rel}: not one of the {BUCKETS} buckets", True)
            for key, record in doc.items():
                asn = int(key)
                if asn % BUCKETS != n:
                    yield problem(f"{rel}: AS{asn} belongs in net/bucket/{asn % BUCKETS}.json", True)
                records[asn] = record
        elif kind == "net/membership.json":
            membership = doc
        elif kind in ("ix/index.json", "fac/index.json"):
            index[rel_path.parts[0]] = {e["id"]: e["net_count"] for e in doc}
        elif kind == "ix/<n>.json":
            asns = {m["asn"] for m in doc["members"]}
            counted["ix"][doc["id"]] = len(asns)
            for asn in asns:
                on_ix.setdefault(asn, set()).add(doc["id"])
            if doc["id"] != int(rel_path.stem):
                yield problem(f"{rel}: its id is {doc['id']}")
            yield from repeats_records(rel, asns, doc["networks"])
        elif kind == "fac/<n>.json":
            counted["fac"][doc["id"]] = len(set(doc["asns"]))
            if doc["id"] != int(rel_path.stem):
                yield problem(f"{rel}: its id is {doc['id']}")
            if doc["asns"] != sorted(set(doc["asns"])):
                yield problem(f"{rel}: asns is not in ascending order without repeats")
            yield from repeats_records(rel, set(doc["asns"]), doc["networks"])

    for rel in ALWAYS:
        if rel not in seen:
            yield problem(f"{rel}: missing")

    # An index and the files it points at must agree, or a link from one leads to a 404. Every IX
    # has a file. A facility has one only when the index gives it networks: a net_count of 0 is
    # how a reader knows not to ask for a file, so one that exists anyway breaks that rule.
    for sub in ("ix", "fac"):
        if sub not in index:
            continue  # missing or not the shape the schema asks for: already reported above
        on_disk = {int(p.stem) for p in (root / sub).glob("*.json") if p.stem.isdigit()}
        listed = set(index[sub])
        with_file = {i for i, count in index[sub].items() if sub == "ix" or count > 0}
        for i in sorted(with_file - on_disk):
            yield problem(f"{sub}/index.json: lists {i}, but {sub}/{i}.json is missing")
        for i in sorted(on_disk - listed):
            yield problem(f"{sub}/{i}.json: not listed in {sub}/index.json")
        for i in sorted((on_disk & listed) - with_file):
            yield problem(f"{sub}/{i}.json: {sub}/index.json gives {i} no networks, so it must have no file")

    # The checks below compare whole sets of files. With a file missing or wrong they would only
    # repeat what is already reported, many times over.
    if found:
        return

    for sub in ("ix", "fac"):
        for i, count in sorted(index[sub].items()):
            if i not in counted[sub]:
                continue  # a facility with no networks, and so no file to count
            if count != counted[sub][i]:
                yield problem(
                    f"{sub}/index.json: gives {i} a net_count of {count}, but {sub}/{i}.json has {counted[sub][i]}"
                )

    # Where a network is: its record, the membership map and the IX files must all say the same.
    for asn, record in sorted(records.items()):
        ix_ids = record["ix_ids"]
        rel = f"net/bucket/{asn % BUCKETS}.json"
        if ix_ids != sorted(set(ix_ids)):
            yield problem(f"{rel}: ix_ids of AS{asn} is not in ascending order without repeats")
        elif set(ix_ids) != on_ix.get(asn, set()):
            yield problem(f"{rel}: AS{asn} has ix_ids {ix_ids}, but the IX files list it on {sorted(on_ix.get(asn, ()))}")
        elif membership.get(str(asn), []) != ix_ids:
            yield problem(f"net/membership.json: AS{asn} is given {membership.get(str(asn))}, but its record has {ix_ids}")
    for key in membership:
        if int(key) not in records:
            yield problem(f"net/membership.json: AS{key} has no network record")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dir", required=True, type=Path, help="the export directory, which holds v1/")
    ap.add_argument("--all", action="store_true", help="list every problem, not only the first")
    a = ap.parse_args(argv)
    root = a.dir / FORMAT_DIR
    if not root.is_dir():
        print(f"no {FORMAT_DIR}/ directory in {a.dir}", file=sys.stderr)
        return 1
    count = 0
    for problem in problems(root):
        count += 1
        print(problem, file=sys.stderr)
        if not a.all:
            break
    if count:
        print(f"the export in {a.dir} does not match its schema", file=sys.stderr)
        return 1
    files = sum(1 for p in root.rglob("*") if p.is_file())
    print(f"validated {files} files in {root} against the schema")
    return 0


if __name__ == "__main__":
    sys.exit(main())
