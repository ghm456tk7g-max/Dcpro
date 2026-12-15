"""Dateipfade. Die Datenbank liegt immer direkt neben der DartTrainer.exe."""
from __future__ import annotations

import os
import sys


def app_dir() -> str:
    """Ordner der .exe (gebaut) bzw. Projektordner (beim Entwickeln)."""
    if getattr(sys, "frozen", False):
        return os.path.dirname(os.path.abspath(sys.executable))
    return os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def db_path() -> str:
    return os.environ.get("DARTTRAINER_DB") or os.path.join(app_dir(), "DartTrainer.db")


def log_path() -> str:
    return os.path.join(app_dir(), "DartTrainer.log")
