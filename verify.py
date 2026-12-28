"""Check the L7 image reconstruction, edit one cell, change one heading and remove a picture."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.dom import minidom as xml
root=Path(__file__).resolve().parent
P='http://schemas.openxmlformats.org/presentationml/2006/main'
A='http://schemas.openxmlformats.org/drawingml/2006/main'
slide='ppt/slides/slide1.xml'
def check(data,edited=False):
    doc=xml.parseString(data)
    items=lambda parent,ns,k:list(parent.getElementsByTagNameNS(ns,k))
    strings=lambda parent:[n.firstChild for n in items(parent,A,'t') if n.firstChild]
    labels=[t for shape in items(doc,P,'sp') for t in strings(shape)]
    tables=items(doc,A,'tbl')
    pictures=items(doc,P,'pic')
    target=[p for p in pictures if items(p,P,'cNvPr')[0].getAttribute('name')=='双目模组']
    assert len(labels)==38 and len(tables)==1 and len(pictures)==10-int(edited)
    rows=items(tables[0],A,'tr')
    grid=[[strings(c)[0] for c in items(r,A,'tc')] for r in rows]
    assert len(rows)==5 and all(len(r)==7 for r in grid)
    assert grid[0][6].data=='F 区' and grid[4][6].data==('59' if edited else '56')
    assert sum(int(v.data) for v in grid[1][1:])==2400
    assert sum(int(v.data) for v in grid[3][1:])==174
    title=[n for n in labels if n.data==('核心组件' if edited else '关键部件')]
    assert len(title)==1 and len(target)==int(not edited)
    print('38 text boxes, 5 x 7 native table, F =',grid[4][6].data,'min,',len(pictures)-1,'image layers + background')
    return doc,grid[4][6],title[0],target
def run(destination):
    with ZipFile(root/'auto-layers.pptx') as z:
        doc,cell,title,photo=check(z.read(slide))
        cell.data='59'
        title.data='核心组件'
        photo[0].parentNode.removeChild(photo[0])
        data=doc.toxml(encoding='utf-8',standalone=True)
        check(data,True)
        with ZipFile(destination,'x',compression=ZIP_DEFLATED) as out:
            for n in z.namelist():out.writestr(n,data if n==slide else z.read(n))
    with ZipFile(destination) as z:check(z.read(slide),True)
if __name__=='__main__':run(root/'edit-test.pptx')

