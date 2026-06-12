#!/usr/bin/env python3
"""Disk space viewer - friendly and clear."""

import shutil
import os

def bar(used, total, width=30):
    filled = int(width * used / total) if total > 0 else 0
    pct = used / total * 100 if total > 0 else 0
    color = "\033[92m" if pct < 70 else "\033[93m" if pct < 90 else "\033[91m"
    reset = "\033[0m"
    return f"{color}{'█' * filled}{'░' * (width - filled)}{reset} {pct:.1f}%"


def human(n):
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(n) < 1024:
            return f"{n:.1f} {unit}"
        n /= 1024
    return f"{n:.1f} PB"


def main():
    usage = shutil.disk_usage("/")
    free = usage.free
    used = usage.used
    total = usage.total

    print()
    print("  \033[1mDisk Space\033[0m")
    print("  " + "─" * 60)
    print(f"\n  \033[1m/\033[0m")
    print(f"  {bar(used, total)}")
    print(f"  Used: {human(used):>10}  Free: {human(free):>10}  Total: {human(total):>10}")

    print()
    print("  " + "─" * 60)
    print()


if __name__ == "__main__":
    main()
