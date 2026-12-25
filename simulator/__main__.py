"""Start a loopback preview with the pinned fixture."""
from urllib.request import urlopen

import uvicorn

from .app import SAMPLE, FIXTURE, app, inspect_sample, load_sample

REVISION = "4b719e4501c8ff98fd3e641c46d3bffe34b9aaa5"


def main():
    if SAMPLE.exists():
        load_sample()
    else:
        print("Fetching the pinned synthetic fixture from GitHub into memory.")
        url = f"https://raw.githubusercontent.com/ericosiu/beat-claude/{REVISION}/{FIXTURE.as_posix()}"
        with urlopen(url, timeout=15) as response:
            app.state.sample = inspect_sample(response.read(65536))
    uvicorn.run(app, host="127.0.0.1", port=8764)


if __name__ == "__main__":
    main()
