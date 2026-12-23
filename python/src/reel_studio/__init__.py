"""Reel Studio: say what you want to promote, get a finished reel."""

from importlib.metadata import PackageNotFoundError, version

try:
    __version__ = version("reel-studio")
except PackageNotFoundError:
    __version__ = "0.0.0"
