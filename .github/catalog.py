"""Validate the entire catalog and emit affected smoke jobs for GitHub Actions."""

import json
import re
import subprocess
import sys

from jsonschema import Draft202012Validator
from smoke import PROBES, ROOT, TEMPORAL


def read(path):
    return json.loads((ROOT / path).read_text())


def catalog():
    templates = {}
    for kind in ("apps", "services"):
        schema = read(f"{kind}/schema.json")
        if schema["$id"] != f"https://github.com/encoredev/examples/blob/cloud-sdk/{kind}/schema.json":
            sys.exit(f"{kind}/schema.json must point to the cloud-sdk branch")
        Draft202012Validator.check_schema(schema)
        validator = Draft202012Validator(schema)
        for folder in sorted((ROOT / kind).iterdir()):
            if not folder.is_dir():
                continue
            path = folder.relative_to(ROOT)
            if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", path.name):
                sys.exit(f"Invalid template ID: {path.name}")
            meta = read(path / "meta.json")
            for error in validator.iter_errors(meta):
                sys.exit(f"{path}/meta.json: {error.message}")
            if meta.get("$schema") != "../schema.json":
                sys.exit(f"{path}/meta.json must reference ../schema.json")
            langs = meta["langs"] if kind == "apps" else [meta["lang"]]
            services = (
                [p.relative_to(ROOT) for p in folder.rglob("encore.service.json")]
                if kind == "apps"
                else [path / "encore.service.json"]
            )
            actual = set()
            for service in services:
                manifest = read(service)
                if manifest.get("$schema") != "https://encore.dev/schemas/service.schema.json":
                    sys.exit(f"Missing or incorrect $schema in {service}")
                actual.add(manifest["lang"])
            if actual != set(langs):
                sys.exit(f"Languages in {path}/meta.json disagree with the service manifests")
            templates[str(path)] = (langs, meta.get("category"))
    missing = {path for path in templates if path != TEMPORAL and not PROBES.get(path)}
    stale = (PROBES.keys() | {TEMPORAL}) - templates.keys()
    if missing or stale:
        sys.exit(f"Update .github/smoke.py. Missing tests: {sorted(missing)}, stale tests: {sorted(stale)}")
    return templates


def matrix(templates, changed):
    # Shared changes, including changes to the probes, exercise the full catalog.
    selected = {"/".join(path.split("/")[:2]) for path in changed}
    full = not selected or not selected.issubset(templates)
    jobs = {}
    for path, (langs, category) in templates.items():
        if not full and path not in selected:
            continue
        group = langs[0]
        if group == "typescript":
            if path.startswith("apps/"):
                group = "typescript-apps"
            elif category == "framework":
                group = "typescript-frameworks"
        job = jobs.setdefault(group, {"group": group, "langs": [], "templates": []})
        job["langs"] = sorted(set(job["langs"]).union(langs))
        job["templates"].append(path)
    return {"include": list(jobs.values())}


if __name__ == "__main__":
    changed = []
    if "--pull-request" in sys.argv:
        # The first parent of the pull request merge commit is the base branch.
        changed = subprocess.check_output(
            ["git", "diff", "--name-only", "--no-renames", "-z", "HEAD^", "HEAD"],
            cwd=ROOT,
            text=True,
        ).split("\0")[:-1]
    print(json.dumps(matrix(catalog(), changed)))
