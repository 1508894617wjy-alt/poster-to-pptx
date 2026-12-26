"""Verify the included sample and write an edited copy. Python 3.9+, standard library."""
from pathlib import Path
from xml.dom import minidom
import zipfile

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'editable.pptx'
SLIDE = 'ppt/slides/slide1.xml'
P = 'http://schemas.openxmlformats.org/presentationml/2006/main'
A = 'http://schemas.openxmlformats.org/drawingml/2006/main'


def fields(node):
    return list(node.getElementsByTagNameNS(A, 't'))


def replace(node, previous, value):
    matches = [n for n in fields(node) if n.firstChild and n.firstChild.data == previous]
    if len(matches) != 1:
        raise ValueError('Expected one matching field: ' + previous)
    matches[0].firstChild.data = value


def inspect(data, edited=False):
    doc = minidom.parseString(data)
    shapes = doc.getElementsByTagNameNS(P, 'sp')
    labels = [s for s in shapes if any(t.firstChild and t.firstChild.data.strip() for t in fields(s))]
    tables = doc.getElementsByTagNameNS(A, 'tbl')
    if len(tables) != 1 or len(labels) != 34:
        raise ValueError('Unexpected sample structure')
    rows = tables[0].getElementsByTagNameNS(A, 'tr')
    grid = [[ ''.join(t.firstChild.data for t in fields(c) if t.firstChild)
              for c in row.getElementsByTagNameNS(A, 'tc')] for row in rows]
    if len(grid) != 4 or any(len(row) != 7 for row in grid):
        raise ValueError('Unexpected table dimensions')
    june = [row[-1] for row in grid]
    photos = [x for x in doc.getElementsByTagNameNS(P, 'cNvPr') if x.getAttribute('name') == '配图1']
    target = ['六月','384','24','16'] if edited else ['六月','360','24','15']
    title = '巡检要点' if edited else '运行重点'
    if june != target or len(photos) != int(not edited) or not any(t.firstChild and t.firstChild.data == title for t in fields(doc)):
        raise ValueError('Field verification failed')
    print(len(labels), 'text shapes | 4 x 7 table | June', june[1:], '| photo present:', bool(photos))
    return doc, rows, photos


def run(output):
    with zipfile.ZipFile(SOURCE) as z:
        doc, rows, photos = inspect(z.read(SLIDE))
        replace(rows[1].getElementsByTagNameNS(A, 'tc')[-1], '360', '384')
        replace(rows[3].getElementsByTagNameNS(A, 'tc')[-1], '15', '16')
        replace(doc, '运行重点', '巡检要点')
        obj = photos[0].parentNode.parentNode
        obj.parentNode.removeChild(obj)
        xml = doc.toxml(encoding='utf-8', standalone=True)
        inspect(xml, True)
        with zipfile.ZipFile(output, 'x', compression=zipfile.ZIP_DEFLATED) as out:
            for name in z.namelist():
                out.writestr(name, xml if name == SLIDE else z.read(name))
    with zipfile.ZipFile(output) as z:
        inspect(z.read(SLIDE), True)


if __name__ == '__main__':
    run(ROOT / 'edit-test.pptx')
