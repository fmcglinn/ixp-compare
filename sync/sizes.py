#!/usr/bin/env python3
"""Report the size of an export, by kind of file, and optionally against another export.

A kind is a file's path with every all-digit name replaced by <n>, so ix/26.json and ix/31.json
are both ix/<n>.json. Nothing here knows the layout, so two exports written by different
versions of export.py can be compared: a kind that exists on one side only is shown as such.

Sizes are the bytes on disk (raw) and the bytes after gzip level 9, each file compressed on its
own, which is how a browser receives it. The views add up the gzip sizes of the files one view
of the site downloads. A view shows n/a when the export has no such files.

It only reports. It never fails because of a size.

Usage: python3 -I sizes.py --dir web/public/data [--compare other/data] [--markdown]
"""

from __future__ import annotations

import argparse
import gzip
import sys
from dataclasses import dataclass, field
from pathlib import Path

NUMBERED = "<n>"


def kind_of(rel: Path) -> str:
    """ix/26.json -> ix/<n>.json. Only a name that is all digits is replaced, so v1 stays v1."""
    parts = list(rel.parts)
    if len(parts) > 1 and parts[-2] == "schema":
        parts[-1] = "*"
    elif rel.stem.isdigit():
        parts[-1] = NUMBERED + rel.suffix
    return "/".join(NUMBERED if p.isdigit() else p for p in parts)


@dataclass
class Stat:
    files: int = 0
    raw: int = 0
    gz: int = 0
    largest: int = 0  # the largest single file, after gzip
    each: list[int] = field(default_factory=list)  # every file's gzip size

    def add(self, raw: int, gz: int) -> None:
        self.files += 1
        self.raw += raw
        self.gz += gz
        self.largest = max(self.largest, gz)
        self.each.append(gz)


@dataclass
class Report:
    kinds: dict[str, Stat]
    total: Stat
    scenarios: dict[str, int | None]


def _top(kinds: dict[str, Stat], suffix: str, n: int) -> list[int] | None:
    """The n largest gzip sizes among kinds whose name ends with suffix. None if there are fewer."""
    sizes = sorted((g for k, st in kinds.items() if _is(k, suffix) for g in st.each), reverse=True)
    return sizes[:n] if len(sizes) >= n else None


def _is(kind: str, suffix: str) -> bool:
    return kind == suffix or kind.endswith("/" + suffix)


def _sum(*groups: list[int] | None) -> int | None:
    return None if any(g is None for g in groups) else sum(sum(g) for g in groups)


PER_IX = f"ix/{NUMBERED}.json"
PER_FAC = f"fac/{NUMBERED}.json"
BUCKET = f"net/bucket/{NUMBERED}.json"

# What one view of the site downloads: (kind, how many of its largest files). A view lists more
# than one way to be served, and the first whose files all exist is the one measured. The later
# ways are for an export that keeps every network, or every facility, in one file: a view that
# shows network names downloads that whole file, and leaving it out would understate the view.
VIEWS: dict[str, list[list[tuple[str, int]]]] = {
    "Overlap of the three largest IXs": [
        [(PER_IX, 3), ("nets.json", 1)],
        [(PER_IX, 3)],
    ],
    "My ASN: looking one network up": [
        [("net/membership.json", 1), (BUCKET, 1)],
        [("nets.json", 1)],
    ],
    "Facility peers: the two largest facilities": [
        [("fac/index.json", 1), (PER_FAC, 2)],
        [("facs.json", 1), ("nets.json", 1)],
    ],
}


def scenarios_of(kinds: dict[str, Stat]) -> dict[str, int | None]:
    out: dict[str, int | None] = {}
    for name, ways in VIEWS.items():
        sums = (_sum(*(_top(kinds, kind, n) for kind, n in way)) for way in ways)
        out[name] = next((v for v in sums if v is not None), None)
    return out


def measure(root: Path) -> Report:
    kinds: dict[str, Stat] = {}
    total = Stat()
    for path in sorted(p for p in root.rglob("*") if p.is_file()):
        data = path.read_bytes()
        gz = len(gzip.compress(data, 9, mtime=0))
        kinds.setdefault(kind_of(path.relative_to(root)), Stat()).add(len(data), gz)
        total.add(len(data), gz)
    return Report(kinds, total, scenarios_of(kinds))


def kb(n: int | None) -> str:
    return "n/a" if n is None else f"{n / 1024:,.1f} KB"


def change(before: int | None, after: int | None) -> str:
    if before is None and after is None:
        return ""
    if before is None:
        return "new"
    if after is None:
        return "removed"
    diff = after - before
    if diff == 0:
        return "no change"
    pct = f" ({diff / before * 100:+.1f}%)" if before else ""
    return f"{'+' if diff > 0 else '-'}{kb(abs(diff))}{pct}"


def _pair(before, after, fmt=str) -> str:
    show = lambda v: "none" if v is None else fmt(v)  # noqa: E731
    return f"{show(before)} → {show(after)}"


def tables(after: Report, before: Report | None = None) -> list[tuple[str, list[str], list[list[str]]]]:
    """(title, header, rows) for the by-kind table and the scenario table."""
    if before is None:
        header = ["Kind", "Files", "Raw", "Gzip", "Largest file (gzip)"]
        row = lambda name, st: [name, f"{st.files:,}", kb(st.raw), kb(st.gz), kb(st.largest)]  # noqa: E731
        kinds = [row(k, st) for k, st in sorted(after.kinds.items())]
        kinds.append(row("Whole export", after.total))
        scen = [[name, kb(v)] for name, v in after.scenarios.items()]
        return [("By kind of file", header, kinds), ("What one view downloads (gzip)", ["View", "Size"], scen)]

    header = ["Kind", "Files", "Raw", "Gzip", "Gzip change", "Largest file (gzip)"]

    def row(name: str, b: Stat | None, a: Stat | None) -> list[str]:
        get = lambda st, attr: None if st is None else getattr(st, attr)  # noqa: E731
        return [
            name,
            _pair(get(b, "files"), get(a, "files"), lambda v: f"{v:,}"),
            _pair(get(b, "raw"), get(a, "raw"), kb),
            _pair(get(b, "gz"), get(a, "gz"), kb),
            change(get(b, "gz"), get(a, "gz")),
            _pair(get(b, "largest"), get(a, "largest"), kb),
        ]

    names = sorted(set(before.kinds) | set(after.kinds))
    kinds = [row(k, before.kinds.get(k), after.kinds.get(k)) for k in names]
    kinds.append(row("Whole export", before.total, after.total))
    scen = [
        [name, kb(before.scenarios.get(name)), kb(v), change(before.scenarios.get(name), v)]
        for name, v in after.scenarios.items()
    ]
    return [
        ("By kind of file, before → after", header, kinds),
        ("What one view downloads (gzip)", ["View", "Before", "After", "Change"], scen),
    ]


def _md(cell: str) -> str:
    """A kind name as code: left bare, the <n> in it would be read as an HTML tag and dropped."""
    return f"`{cell}`" if NUMBERED in cell or cell.endswith((".json", "/*")) else cell


def render(after: Report, before: Report | None = None, markdown: bool = False) -> str:
    out: list[str] = []
    for title, header, rows in tables(after, before):
        if markdown:
            out += [f"### {title}", "", "| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
            out += ["| " + " | ".join(map(_md, r)) + " |" for r in rows]
        else:
            widths = [max(len(x[i]) for x in [header, *rows]) for i in range(len(header))]
            line = lambda r: "  ".join(c.ljust(w) for c, w in zip(r, widths)).rstrip()  # noqa: E731
            out += [title, line(header), line(["-" * w for w in widths]), *map(line, rows)]
        out.append("")
    return "\n".join(out)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dir", required=True, type=Path, help="the export to report on")
    ap.add_argument("--compare", type=Path, help="an earlier export to show it against (the 'before')")
    ap.add_argument("--markdown", action="store_true", help="print Markdown tables")
    a = ap.parse_args(argv)
    for d in (a.dir, a.compare):
        if d is not None and not d.is_dir():
            print(f"not a directory: {d}", file=sys.stderr)
            return 1
    before = measure(a.compare) if a.compare else None
    print(render(measure(a.dir), before, a.markdown))
    return 0


if __name__ == "__main__":
    sys.exit(main())
