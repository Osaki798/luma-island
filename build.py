"""Bundle one self-contained UI for WebView2 and the browser preview."""
from pathlib import Path
src = Path(__file__).resolve().parent / 'src'
html = (src / 'layout.html').read_text(encoding='utf-8')
for slot, name in [('CSS','style.css'),('ART','art.js'),('ICON','icons.js'),
                   ('PLAYER','player.js'),('QR','qr.js'),('TOOLS','tools.js'),('APP','actions.js')]:
    marker = '/*' + slot + '*/'
    assert html.count(marker) == 1
    html = html.replace(marker, (src / name).read_text(encoding='utf-8'))
(src.parent / 'Preview.html').write_bytes(html.encode('utf-8'))
