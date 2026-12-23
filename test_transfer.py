"""Exercise the actual embedded phone page and a loopback-only transfer."""
from pathlib import Path
import http.client
import subprocess
import time
from urllib.parse import urlsplit, quote

link = Path('obj/loopback.url')
link.unlink(missing_ok=True)
box = Path('obj/testbox')
before = set(box.glob('*'))
process = subprocess.Popen(['dist/Luma-Island-0.4.0-x64.exe', '--transfer-test'])
try:
    for _ in range(120):
        if link.exists() and link.stat().st_size:
            break
        assert process.poll() is None, process.returncode
        time.sleep(.05)
    url = urlsplit(link.read_text())
    assert url.hostname == '127.0.0.1' and len(url.fragment) == 32
    def send(data=None, secret=url.fragment, name='Проба.mp4'):
        client = http.client.HTTPConnection(url.netloc, timeout=5)
        if data is None:
            client.request('GET', '/')
        else:
            client.request('POST','/upload',data,{'Origin':'http://'+url.netloc,'X-Luma-Name':quote(name, safe=''),'X-Luma-Token':secret})
        response = client.getresponse()
        body = response.read()
        client.close()
        if data is None:
            assert b'XMLHttpRequest' in body and url.fragment.encode() not in body
        return response.status
    assert send() == 200
    assert send(b'test',secret='invalid') == 403
    assert send(b'test',name='../test.txt') == 400
    payload = bytes(range(256))*8192
    assert send(payload) == 201
    assert process.wait(timeout=5) == 0
    received = set(box.glob('*')) - before
    assert len(received) == 1
    dest = received.pop()
    assert dest.name.endswith('_Проба.mp4') and dest.read_bytes() == payload
    dest.unlink()
    print('Local transfer, Unicode name, 2 MiB round trip and session checks OK')
finally:
    link.unlink(missing_ok=True)
    if process.poll() is None:
        process.terminate()

