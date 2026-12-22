"""Check the actual packaged activity downloads using Poppler."""
import subprocess
import sys
from pathlib import Path

pack = Path(sys.argv[1] if len(sys.argv)>1 else "dist-site")/"activities"
source = Path(__file__).resolve().parents[2]/"site"/"activities"
places = ("farm", "factory", "railway", "village", "builders", "wildwood", "power", "moon")
cards = [place+suffix for place in places for suffix in ("", "2")]

def check(name, pages):
    pdf = pack/(name+".pdf")
    assert pdf.read_bytes() == (source/pdf.name).read_bytes(), pdf
    info = subprocess.check_output(["pdfinfo", "-f", "1", "-l", str(pages),pdf], text=True)
    assert sum("(A4)" in line for line in info.splitlines()) == pages, name
    out = subprocess.check_output(["pdftotext","-layout",pdf,"-"],text=True)
    sheets = [" ".join(line.split()) for line in out.split("\f") if line.strip()]
    assert len(sheets)==pages and all(len(text)>150 for text in sheets), name
    return sheets

collection = check("adventures",16)
answers = check("answers",8)
for index,card in enumerate(cards):
    assert check(card,1)[0] == collection[index], card
    print(index+1,card,collection[index][:48])
print("All 16 A4 sheets match the combined booklet in order. Eight A4 answer pages present.")
