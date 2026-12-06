"""Compare the private source DOCX, import JSON and local database without logging names."""
import argparse
import collections
import json
import sqlite3
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path)
parser.add_argument("--json-path", type=Path, default=Path(".data/student-roster.json"))
parser.add_argument("--db-path", type=Path, default=Path(".data/revision.sqlite"))
args = parser.parse_args()
ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
with zipfile.ZipFile(args.source) as archive:
    root = ET.fromstring(archive.read("word/document.xml"))
rows = [
    ["".join(t.text or "" for t in cell.findall(".//w:t", ns)) for cell in row.findall("./w:tc", ns)]
    for row in root.findall(".//w:tbl/w:tr", ns)
]
assert rows[0][1:4] == ["Họ và tên", "Giới tính", "Lớp"], "Unexpected source columns"
source = rows[1:]
students = json.loads(args.json_path.read_text(encoding="utf-8"))
expected = collections.Counter((r[1], r[3], r[2]) for r in source)
actual = collections.Counter((r["name"], r["grade"], r["gender"]) for r in students)
assert expected == actual, "DOCX and JSON differ; inspect privately before importing"
assert all(s["id"] == f"cdya-2026-{i:04d}" for i, s in enumerate(students, 1)), "Student IDs do not match source positions"
with sqlite3.connect(args.db_path.resolve().as_uri() + "?mode=ro", uri=True) as db:
    saved = db.execute("SELECT id,name,grade,gender FROM roster_students").fetchall()
    schools = db.execute("SELECT DISTINCT school FROM roster_students").fetchall()
assert sorted(saved) == sorted(tuple(s[k] for k in ("id", "name", "grade", "gender")) for s in students), "Database and import file differ"
assert schools == [("Trường TH&THCS Chư Đang Ya",)], "Unexpected school"
groups = collections.defaultdict(list)
for student in students:
    groups[(student["name"], student["grade"])].append(student["id"])
print(json.dumps({
    "result": "PASS",
    "source_students": len(source),
    "json_students": len(students),
    "database_students": len(saved),
    "classes": dict(sorted(collections.Counter(s["grade"] for s in students).items())),
    "duplicate_name_class_ids": [ids for ids in groups.values() if len(ids) > 1],
}, ensure_ascii=True, indent=2))
