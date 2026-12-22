"""Build both browser packages from an explicit list of source files."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
EXTENSION = ROOT / "extension"
USERSCRIPTS = ROOT / "userscripts"
DIST = ROOT / "dist"
LOGGER = "Log to Dreaming Spanish.user.js"
TRACKER = "Dreaming Spanish Achievement Progress.user.js"


def build():
    DIST.mkdir(exist_ok=True)
    with ZipFile(DIST / "DreamingSpanish.zip", "w", ZIP_DEFLATED) as archive:
        for name in ("manifest.json", "achievements.js", "background.js", "youtube.js",
                     "icon.svg", "options.html", "options.css", "options.js"):
            archive.write(EXTENSION / name, name)

    tracker = ((USERSCRIPTS / "tracker.header.js").read_bytes() + b"\n"
               + (EXTENSION / "achievements.js").read_bytes())
    (DIST / TRACKER).write_bytes(tracker)
    with ZipFile(DIST / "IMPORT-IN-VIOLENTMONKEY-Dreaming-Spanish.zip", "w", ZIP_DEFLATED) as archive:
        archive.writestr(TRACKER, tracker)
        archive.write(USERSCRIPTS / LOGGER, LOGGER)


if __name__ == "__main__":
    build()
