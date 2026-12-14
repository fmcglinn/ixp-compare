#!/usr/bin/env python3
"""Check an export against its JSON Schema, so a file that breaks the contract is never deployed.

The schema used is the copy inside the export (<dir>/v1/schema/), which is the copy that gets
published: what a consumer is told is what was checked.

It fails when:
  - a schema file is not itself valid JSON Schema, or one of the expected schemas is missing
  - a file does not match the schema for its kind
  - a file is of no known kind, so nothing describes it
  - a file every export must have is missing, among them all 256 network buckets
  - an index lists an IX or facility that has no file of its own, or the reverse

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


def problems(root: Path):
    """Yield every problem found under root (<dir>/v1), as text. A sound export yields none."""
    schema_dir = root / "schema"
    validators: dict[str, Draft202012Validator] = {}
    for name in sorted(set(KINDS.values())):
        path = schema_dir / f"{name}.schema.json"
        if not path.is_file():
            yield f"schema/{path.name}: missing"
            continue
        try:
            schema = load(path)
            Draft202012Validator.check_schema(schema)
        except (ValueError, SchemaError) as e:
            yield f"schema/{path.name}: not a valid JSON Schema: {str(e).splitlines()[0]}"
            continue
        validators[name] = Draft202012Validator(schema)

    seen: set[str] = set()
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        rel = path.relative_to(root)
        if rel.parts[0] == "schema":
            continue
        seen.add(rel.as_posix())
        schema_name = KINDS.get(kind_of(rel))
        if schema_name is None:
            yield f"{rel.as_posix()}: no schema describes this file"
            continue
        if schema_name not in validators:
            continue  # already reported above
        try:
            doc = load(path)
        except ValueError as e:
            yield f"{rel.as_posix()}: not JSON: {e}"
            continue
        error = next(iter(validators[schema_name].iter_errors(doc)), None)
        if error is not None:
            yield f"{rel.as_posix()}: at {where(error)}: {error.message[:300]}"

    for rel in ALWAYS:
        if rel not in seen:
            yield f"{rel}: missing"

    # An index and the files it points at must agree, or a link from one leads to a 404.
    for sub in ("ix", "fac"):
        index = root / sub / "index.json"
        if not index.is_file():
            continue
        try:
            listed = {e["id"] for e in load(index)}
        except (ValueError, TypeError, KeyError):
            continue  # not the shape the schema asks for: already reported above
        on_disk = {int(p.stem) for p in (root / sub).glob("*.json") if p.stem.isdigit()}
        for i in sorted(listed - on_disk):
            yield f"{sub}/index.json: lists {i}, but {sub}/{i}.json is missing"
        for i in sorted(on_disk - listed):
            yield f"{sub}/{i}.json: not listed in {sub}/index.json"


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
