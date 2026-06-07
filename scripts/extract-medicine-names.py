import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree.ElementTree import parse, iterparse

NS = {
    "main": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "rel": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "pkgrel": "http://schemas.openxmlformats.org/package/2006/relationships",
}


def cell_column(cell_ref):
    return re.sub(r"\d+", "", cell_ref or "")


def cell_text(cell):
    value = cell.find("main:v", NS)
    if value is not None:
        return value.text or ""

    inline = cell.find("main:is", NS)
    if inline is not None:
        parts = [node.text or "" for node in inline.iter() if node.tag.endswith("}t")]
        return "".join(parts)

    return ""


def workbook_sheets(zf):
    rels = {}
    rel_root = parse(zf.open("xl/_rels/workbook.xml.rels")).getroot()
    for rel in rel_root:
        rels[rel.attrib["Id"]] = "xl/" + rel.attrib["Target"].lstrip("/")

    book_root = parse(zf.open("xl/workbook.xml")).getroot()
    sheets = []
    for sheet in book_root.findall(".//main:sheet", NS):
        sheets.append((sheet.attrib["name"], rels[sheet.attrib[f"{{{NS['rel']}}}id"]]))
    return sheets


def resolve_shared_strings(zf, wanted):
    if not wanted or "xl/sharedStrings.xml" not in zf.namelist():
        return {}

    resolved = {}
    index = -1
    for event, elem in iterparse(zf.open("xl/sharedStrings.xml"), events=("end",)):
        if elem.tag.endswith("}si"):
            index += 1
            if index in wanted:
                resolved[index] = "".join(node.text or "" for node in elem.iter() if node.tag.endswith("}t"))
                if len(resolved) == len(wanted):
                    break
            elem.clear()
    return resolved


def find_name_column(zf, sheet_path):
    shared_indices = set()
    header_cells = []

    for event, row in iterparse(zf.open(sheet_path), events=("end",)):
        if row.tag.endswith("}row"):
            row_num = int(row.attrib.get("r", "0"))
            if row_num > 20:
                break

            for cell in row:
                if not cell.tag.endswith("}c"):
                    continue
                raw = cell_text(cell)
                if cell.attrib.get("t") == "s" and raw.isdigit():
                    shared_indices.add(int(raw))
                header_cells.append((cell_column(cell.attrib.get("r", "")), cell.attrib.get("t"), raw))
            row.clear()

    shared = resolve_shared_strings(zf, shared_indices)
    for column, cell_type, raw in header_cells:
        text = shared.get(int(raw), "") if cell_type == "s" and raw.isdigit() else raw
        normalized = re.sub(r"[^a-z0-9]+", "", text.strip().lower())
        if normalized in {"name", "drugname", "medicinename", "productname"}:
            return column

    return None


def collect_names_from_sheet(zf, sheet_path, name_column):
    shared_indices = set()
    direct_names = []

    for event, row in iterparse(zf.open(sheet_path), events=("end",)):
        if row.tag.endswith("}row"):
            row_num = int(row.attrib.get("r", "0"))
            if row_num <= 1:
                row.clear()
                continue

            for cell in row:
                if not cell.tag.endswith("}c") or cell_column(cell.attrib.get("r", "")) != name_column:
                    continue

                raw = cell_text(cell)
                if not raw:
                    continue
                if cell.attrib.get("t") == "s" and raw.isdigit():
                    shared_indices.add(int(raw))
                else:
                    direct_names.append(raw.strip())
            row.clear()

    shared = resolve_shared_strings(zf, shared_indices)
    return direct_names + list(shared.values())


def clean_name(value):
    value = re.sub(r"\s+", " ", str(value)).strip()
    if not value or value.lower() == "name":
        return ""
    return value


def extract_names(path):
    names = []
    with zipfile.ZipFile(path) as zf:
        for sheet_name, sheet_path in workbook_sheets(zf):
            name_column = find_name_column(zf, sheet_path)
            if not name_column:
                continue

            print(f"{Path(path).name}: using sheet '{sheet_name}', column {name_column}", file=sys.stderr)
            names.extend(collect_names_from_sheet(zf, sheet_path, name_column))

    return [name for name in (clean_name(item) for item in names) if name]


def main():
    output = Path("data/medicineNames.json")
    source_paths = [
        Path(r"c:\Users\purvi\Desktop\excess\Drugs Jan26 Part 1 of 2.xlsx"),
        Path(r"c:\Users\purvi\Desktop\excess\Drugs Jan26 Part 2 of 2.xlsx"),
    ]

    all_names = []
    for source in source_paths:
        all_names.extend(extract_names(source))

    unique_names = sorted(set(all_names), key=str.lower)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(unique_names, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(unique_names)} names to {output}")


if __name__ == "__main__":
    main()
