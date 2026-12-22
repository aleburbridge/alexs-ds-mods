"""Replace the single local package only after a successful build."""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
EXTENSION = ROOT / "extension"
USERSCRIPTS = ROOT / "userscripts"
OUTPUT = ROOT / "oxhouse-ds-mod.zip"
LOGGER = "Log to Dreaming Spanish.user.js"
TRACKER = "Dreaming Spanish Achievement Progress.user.js"


def build(*, firefox=False, with_logger=False):
    with TemporaryDirectory(dir=ROOT) as temp:
        package = Path(temp) / OUTPUT.name
        with ZipFile(package, "w", ZIP_DEFLATED) as archive:
            if firefox:
                for name in ("manifest.json", "achievements.js", "theater.js", "background.js",
                             "youtube.js", "icon.svg", "options.html", "options.css", "options.js"):
                    archive.write(EXTENSION / name, name)
            else:
                tracker = b"\n".join(path.read_bytes() for path in (
                    USERSCRIPTS / "tracker.header.js",
                    EXTENSION / "achievements.js",
                    EXTENSION / "theater.js",
                ))
                archive.writestr(TRACKER, tracker)
                if with_logger:
                    archive.write(USERSCRIPTS / LOGGER, LOGGER)
        package.replace(OUTPUT)
    print(OUTPUT)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--with-logger", action="store_true", help="Include the YouTube userscript")
    options.add_argument("--firefox", action="store_true", help="Build the Firefox extension instead")
    build(**vars(parser.parse_args()))
