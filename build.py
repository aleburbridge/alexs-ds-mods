"""Build a browser package or standalone Violentmonkey scripts."""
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
TRACKER = "Dreaming Spanish Achievement Progress.user.js"


def logger_script():
    return b"\n".join(path.read_bytes() for path in (
        USERSCRIPTS / "logger.header.js",
        EXTENSION / "cache.js",
        EXTENSION / "daily.js",
        EXTENSION / "logs.js",
        EXTENSION / "video-page.js",
        EXTENSION / "video-logger.js",
        USERSCRIPTS / "logger.js",
    ))


def tracker_script():
    return b"\n".join(path.read_bytes() for path in (
        USERSCRIPTS / "tracker.header.js",
        EXTENSION / "cache.js",
        EXTENSION / "achievements.js",
        EXTENSION / "theater.js",
    ))


def build_userscripts():
    output = ROOT / "dist" / "userscripts"
    output.mkdir(parents=True, exist_ok=True)
    (output / "tracker.user.js").write_bytes(tracker_script())
    (output / "logger.user.js").write_bytes(logger_script())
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


def build(*, firefox=False, chrome=False, with_logger=True):
    output = OUTPUT
    if firefox:
        output = FIREFOX_OUTPUT
    elif chrome:
        output = CHROME_OUTPUT
    elif not with_logger:
        output = ROOT / "dist" / "tracker.zip"
    output.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=ROOT) as temp:
        package = Path(temp) / output.name
        with ZipFile(package, "w", ZIP_DEFLATED) as archive:
            if firefox or chrome:
                package_extension(archive, chrome)
            else:
                archive.writestr(TRACKER, tracker_script())
                if with_logger:
                    archive.writestr(LOGGER, logger_script())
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
    options.add_argument("--userscripts", action="store_true", help="Build both .user.js files in dist/userscripts/")
    options.add_argument("--with-logger", action="store_true", default=True, help="Include the video logger userscript (default)")
    options.add_argument("--tracker-only", action="store_false", dest="with_logger", help="Build dist/tracker.zip without the video logger userscript")
    options.add_argument("--firefox", action="store_true", help="Build the Firefox extension instead")
    options.add_argument("--chrome", action="store_true", help="Build the Chrome extension in dist/")
    args = parser.parse_args()
    if args.userscripts:
        build_userscripts()
    else:
        build(firefox=args.firefox, chrome=args.chrome, with_logger=args.with_logger)
