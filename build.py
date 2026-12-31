"""Build a browser package or the combined Violentmonkey script."""
import json
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
EXTENSION = ROOT / "extension"
USERSCRIPTS = ROOT / "userscripts"
OUTPUT = ROOT / "alexs-ds-mods.zip"
FIREFOX_OUTPUT = ROOT / "dist" / "alexs-ds-mods-firefox.zip"
CHROME_OUTPUT = ROOT / "dist" / "alexs-ds-mods-chrome.zip"
LOGGER = "Log to Dreaming Spanish.user.js"


def userscript():
    # Keep the logger's identity and storage. The UI needs the DOM, while
    # playback and sync listeners should start at document-start.
    return b"\n".join((
        (USERSCRIPTS / "logger.header.js").read_bytes(),
        (EXTENSION / "cache.js").read_bytes(),
        (EXTENSION / "daily.js").read_bytes(),
        (EXTENSION / "logs.js").read_bytes(),
        (EXTENSION / "video-page.js").read_bytes(),
        (EXTENSION / "video-logger.js").read_bytes(),
        b"function mountDreaming() {",
        (EXTENSION / "achievements.js").read_bytes(),
        (EXTENSION / "theater.js").read_bytes(),
        b"}",
        (USERSCRIPTS / "logger.js").read_bytes(),
    ))


def build_userscripts():
    output = ROOT / "dist" / "userscripts"
    output.mkdir(parents=True, exist_ok=True)
    (output / "tracker.user.js").unlink(missing_ok=True)
    (output / "logger.user.js").write_bytes(userscript())
    print(output)


def package_extension(archive, chrome):
    for name in ("icon.svg", "cache.js", "daily.js", "sync.js"):
        archive.write(EXTENSION / name, name)
    if chrome:
        manifest = json.loads((EXTENSION / "manifest.json").read_text(encoding="utf-8"))
        del manifest["browser_specific_settings"]
        manifest["minimum_chrome_version"] = "130"  # storage.local.getKeys()
        scripts = manifest["background"]["scripts"]
        worker = scripts[-1]
        manifest["background"] = {"service_worker": worker}
        archive.writestr(worker, b"\n".join((EXTENSION / name).read_bytes() for name in scripts))
        manifest["icons"] = {str(n): f"icon{n}.png" for n in (16, 32, 48, 128)}
        archive.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
        for name in manifest["icons"].values():
            archive.write(EXTENSION / name, name)
    else:
        archive.write(EXTENSION / "manifest.json", "manifest.json")
        archive.write(EXTENSION / "toolbar.js", "toolbar.js")
        archive.write(EXTENSION / "background.js", "background.js")
    for name in ("achievements.js", "theater.js", "logs.js", "video-page.js", "video-logger.js", "video-init.js",
                 "options.html", "options.css", "options.js"):
        archive.write(EXTENSION / name, name)


def build(*, firefox=False, chrome=False):
    output = OUTPUT
    if firefox:
        output = FIREFOX_OUTPUT
    elif chrome:
        output = CHROME_OUTPUT
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=ROOT) as temp:
        package = Path(temp) / output.name
        with ZipFile(package, "w", ZIP_DEFLATED) as archive:
            if firefox or chrome:
                package_extension(archive, chrome)
            else:
                archive.writestr(LOGGER, userscript())
        if chrome:
            unpacked = output.parent / "chrome"
            with ZipFile(package) as archive:
                archive.extractall(unpacked)
            print(unpacked)
        package.replace(output)
    print(output)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--userscripts", action="store_true", help="Build dist/userscripts/logger.user.js")
    options.add_argument("--firefox", action="store_true", help="Build the Firefox extension instead")
    options.add_argument("--chrome", action="store_true", help="Build the Chrome extension in dist/")
    args = parser.parse_args()
    if args.userscripts:
        build_userscripts()
    else:
        build(firefox=args.firefox, chrome=args.chrome)
