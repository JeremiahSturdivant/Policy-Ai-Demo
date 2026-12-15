"""Extract published cells, without modelling. Requires openpyxl.
Usage: python3 scripts/extract_inputs.py [directory containing us2025.csv and snap.zip]
"""
import csv
import io
from pathlib import Path
import re
import sys
from urllib.request import urlopen
from zipfile import ZipFile
import openpyxl

ROOT = Path(__file__).resolve().parents[1] / 'data'
CENSUS = 'https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv'
SNAP = 'https://www.fns.usda.gov/sites/default/files/resource-files/snap-zip-fy69tocurrent-11.zip'


def read(name, url):
    if len(sys.argv) == 2:
        return (Path(sys.argv[1]) / name).read_bytes()
    with urlopen(url, timeout=45) as response:
        return response.read()


def extract():
    population = csv.DictReader(io.StringIO(read('us2025.csv', CENSUS).decode('latin-1')))
    regions = {}
    for item in population:
        if item['SUMLEV'] in {'010', '040'} and item['STATE'] != '72':
            regions[item['NAME']] = [item['POPESTIMATE' + str(y)] for y in range(2020, 2026)]
    assert len(regions) == 52
    cells = []
    with ZipFile(io.BytesIO(read('snap.zip', SNAP))) as archive:
        for fy in range(2020, 2026):
            book = openpyxl.load_workbook(io.BytesIO(archive.read(f'FY{fy % 100}.xlsx')),
                                          data_only=True, read_only=True)
            for sheet in book:
                place = ''
                for label, households, people, dollars, *_ in sheet.values:
                    if households is None:
                        place = 'United States' if label == 'US Summary' else label
                    elif place in regions and re.fullmatch('[A-Za-z]{3} [0-9]{4}', str(label)):
                        cells.append([place, fy, label, households, people, dollars])
            book.close()
    assert len(cells) == 52 * 6 * 12, len(cells)
    with open(ROOT / 'population.csv', 'w', newline='') as out:
        writer = csv.writer(out, lineterminator='\n')
        writer.writerow(['region', *range(2020, 2026)])
        writer.writerows([name, *row] for name, row in regions.items())
    with open(ROOT / 'snap.csv', 'w', newline='') as out:
        writer = csv.writer(out, lineterminator='\n')
        writer.writerow(['region', 'fy', 'month', 'households', 'people', 'benefit_dollars'])
        writer.writerows(cells)


if __name__ == '__main__':
    extract()
