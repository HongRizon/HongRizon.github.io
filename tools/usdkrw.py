"""Reproduce 90% historical interval coverage. Python 3.9+, standard library only.

Save usdkrw.csv beside this script and run python usdkrw.py.
Alternatively pass a CSV path. The repository copy uses ../data/usdkrw.csv.
"""
import argparse
import csv
from datetime import date
from math import isfinite, log, sqrt
from pathlib import Path

WARMUP = 20
HORIZON = 20
DECAY = 0.94
Z90 = 1.6448536
FIRST_END = date(2000, 1, 1)


def load(path):
    days, rates = [], []
    with path.open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            day = date.fromisoformat(row["date"])
            rate = float(row["krw_per_usd"])
            if (days and day <= days[-1]) or not (isfinite(rate) and rate > 0):
                raise ValueError(f"Invalid rate or date order at {day}")
            days.append(day)
            rates.append(rate)
    return days, rates


def coverage(days, rates):
    """Compare three events on the same set of end dates. Windows overlap."""
    if len(days) != len(rates) or len(days) <= WARMUP + HORIZON:
        raise ValueError("Need matching dates and rates and at least 41 observations")
    returns = [0.0] + [log(b / a) for a, b in zip(rates, rates[1:])]
    variances = [0.0] * WARMUP
    variances.append(sum(r * r for r in returns[1:WARMUP + 1]) / WARMUP)
    for r in returns[WARMUP + 1:]:
        variances.append(DECAY * variances[-1] + (1 - DECAY) * r * r)

    def inside(origin, step):
        # Fix the volatility estimate at the origin for the full horizon.
        width = Z90 * sqrt(step * variances[origin])
        return abs(log(rates[origin + step] / rates[origin])) <= width

    count = one = end = path = 0
    for t in range(WARMUP + HORIZON, len(days)):
        if days[t] < FIRST_END:
            continue
        count += 1
        one += inside(t - 1, 1)
        end += inside(t - HORIZON, HORIZON)
        path += all(inside(t - HORIZON, k) for k in range(1, HORIZON + 1))
    if count == 0:
        raise ValueError("No complete forecasts at the evaluation dates")
    return count, one, end, path


def main():
    here = Path(__file__).resolve().parent
    default = here / "usdkrw.csv"
    if not default.is_file():
        default = here.parent / "data" / "usdkrw.csv"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, nargs="?", default=default)
    days, rates = load(parser.parse_args().csv)
    n, *hits = coverage(days, rates)
    print(f"{len(rates):,} observations, {days[0]} to {days[-1]}")
    for label, hit in zip(("Next observation", "20th observation", "All 20 observations"), hits):
        print(f"{label:<22} {hit:,}/{n:,}  {hit / n:.1%}")


if __name__ == "__main__":
    main()
