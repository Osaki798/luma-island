"""Check the EXE's Ollama-compatible request using a local fixture, without an account."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread
import json
import subprocess

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        assert self.path == '/v1/chat/completions'
        assert 'Authorization' not in self.headers
        obj = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert obj['model'] == 'luma-fixture'
        assert obj['messages'][-1] == {'role':'user','content':'Где Луна?'}
        assert obj['stream'] is False
        reply = {'choices':[{'message':{'role':'assistant','content':'Спутник Земли'}}]}
        data = json.dumps(reply, ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

with HTTPServer(('127.0.0.1',11434), Handler) as server:
    Thread(target=server.handle_request, daemon=True).start()
    subprocess.run(['dist/Luma-Island-0.4.0-x64.exe', '--model-test'], check=True, timeout=15)
print('Native assistant request and Russian answer matched the local fixture')

