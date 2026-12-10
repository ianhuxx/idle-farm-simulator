"""Publish the committed game and its downloadable packages to GitHub Pages.

Uses the configured origin and a temporary Git index. The current working
branch and index stay available for development throughout publication.
"""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]

def git(*args, env=None):
    return subprocess.check_output(["git", *args], cwd=ROOT, env=env, text=True).strip()

if git("status", "--porcelain", "--", "dist", "scripts"):
    raise SystemExit("Commit the game and packaging scripts before publishing their release.")
subprocess.run([sys.executable, "scripts/package.py"], cwd=ROOT, check=True)
parent = None
if git("ls-remote", "--heads", "origin", "gh-pages"):
    git("fetch", "origin", "gh-pages")
    parent = git("rev-parse", "FETCH_HEAD")
with tempfile.TemporaryDirectory() as temp:
    env = {**os.environ, "GIT_INDEX_FILE": str(Path(temp) / "index")}
    git("read-tree", "HEAD:dist", env=env)
    for name in ["index.html", "Fieldwork-offline.html", "Fieldwork-itch.zip", "Fieldwork-itch-listing-kit.zip"]:
        blob = git("hash-object", "-w", str(ROOT / "release" / name))
        git("update-index", "--add", "--cacheinfo", f"100644,{blob},downloads/{name}", env=env)
    tree = git("write-tree", env=env)
if parent and tree == git("rev-parse", parent + "^{tree}"):
    print("The remote Pages branch already contains this release.")
else:
    sha = git("rev-parse", "--short", "HEAD")
    parent_args = ["-p", parent] if parent else []
    commit = git("commit-tree", tree, *parent_args, "-m", "Publish Fieldwork " + sha)
    git("push", "origin", f"{commit}:refs/heads/gh-pages")
    print("Published Pages source", commit)
