import os
import urllib.request

BASE_URL = "https://raw.githubusercontent.com/KunalBagaria/rustyvibes-v2/main/assets/soundpacks/kbsim"
PACKS = ["holypanda", "cream", "blackink", "buckling", "boxnavy", "topre"]

PRESS_FILES = [
    "SPACE.mp3", "ENTER.mp3", "BACKSPACE.mp3",
    "GENERIC_R0.mp3", "GENERIC_R1.mp3", "GENERIC_R2.mp3", "GENERIC_R3.mp3", "GENERIC_R4.mp3"
]

RELEASE_FILES = [
    "SPACE.mp3", "ENTER.mp3", "BACKSPACE.mp3", "GENERIC.mp3"
]

DEST_DIR = os.path.join("src", "sounds", "packs")

def download_file(url, dest_path):
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "KeyVibes-Soundpack-Downloader"})
    try:
        with urllib.request.urlopen(req) as resp, open(dest_path, "wb") as f:
            f.write(resp.read())
        return True
    except Exception as e:
        print(f"Failed {url}: {e}")
        return False

total_downloaded = 0
for pack in PACKS:
    print(f"Downloading authentic switch pack: {pack}...")
    # Press files
    for f in PRESS_FILES:
        url = f"{BASE_URL}/{pack}/press/{f}"
        dest = os.path.join(DEST_DIR, pack, "press", f)
        if download_file(url, dest):
            total_downloaded += 1

    # Release files
    for f in RELEASE_FILES:
        url = f"{BASE_URL}/{pack}/release/{f}"
        dest = os.path.join(DEST_DIR, pack, "release", f)
        if download_file(url, dest):
            total_downloaded += 1

print(f"Finished! Successfully downloaded {total_downloaded} realistic audio files across 6 mechanical switch packs.")
