"""Start a loopback preview with the pinned fixture."""

import uvicorn

from .app import app, load_sample


def main():
    load_sample()
    uvicorn.run(app, host="127.0.0.1", port=8764)


if __name__ == "__main__":
    main()
