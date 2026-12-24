"""Optional loopback bridge for a local llama.cpp OpenAI-style server."""
import argparse
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen

LABELS = ['咖啡','美食','摄影','散步','生活','文化','夜景','高处','购物','亲子','室内','户外']
SCHEMA = {
    'type': 'object',
    'properties': {'hints': {'type': 'array', 'maxItems': 4, 'items': {
        'type': 'object',
        'properties': {'tag': {'enum': LABELS}, 'evidence': {'type': 'string', 'maxLength': 80}},
        'required': ['tag', 'evidence'], 'additionalProperties': False,
    }}},
    'required': ['hints'], 'additionalProperties': False,
}
INSTRUCTIONS = (
    '识别旅客肯定表达的出游兴趣。同一标签只能出现一次。'
    '每个兴趣要带一个直接支持的原文短语，逐字复制。'
    '不喜欢、不要、反事实、转述和假设的需求不输出。'
    '无正向证据时返回空数组。不能推测价格、时间、路线、预约。'
)
EXAMPLES = [
    ('不用上楼，也不喝咖啡，只想走走有树的路。', {'hints':[{'tag':'散步','evidence':'只想走走有树的路'}]}),
    ('想在巷子里的旧唱片铺逛会儿。', {'hints':[{'tag':'生活','evidence':'想在巷子里的旧唱片铺逛会儿'}]}),
    ('她同事说喜欢摄影，我没有特别想去的。', {'hints':[]}),
]



class Handler(SimpleHTTPRequestHandler):
    backend_port = 18127

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=Path(__file__).resolve().parent, **kwargs)

    def json_response(self, code, body):
        payload = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(payload)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        if self.path not in ('/api/intent','/api/excerpt'):
            return self.json_response(404, {'error': 'Not found'})
        origin = self.headers.get('Origin')
        allowed_origin = f'http://127.0.0.1:{self.server.server_port}'
        if origin != allowed_origin or self.headers.get('Host') != allowed_origin.removeprefix('http://'):
            return self.json_response(403, {'error': 'Open from the local prototype URL'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 8192:
                raise ValueError
            body = json.loads(self.rfile.read(length))
            text = body['text']
            if not isinstance(text, str) or not 0 < len(text.strip()) <= 500:
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return self.json_response(400, {'error': 'Expected one short text input'})

        excerpt = self.path == '/api/excerpt'
        instructions = (
            'Copy one short continuous clause from the travel note, verbatim. '
            'Prefer a personal aspiration or image. Exclude budgets, names and booking details. '
            'Return an empty string if there is no suitable excerpt.'
        ) if excerpt else INSTRUCTIONS
        format_schema = {
            'type':'object', 'properties':{'quote':{'type':'string','maxLength':40}},
            'required':['quote'], 'additionalProperties':False
        } if excerpt else SCHEMA
        messages = [{'role':'system','content':instructions}]
        if not excerpt:
            for sentence, output in EXAMPLES:
                messages.append({'role':'user','content':sentence})
                messages.append({'role':'assistant','content':json.dumps(output, ensure_ascii=False)})
        messages.append({'role':'user','content':text})
        request = {
            'messages': messages,
            'response_format': {'type': 'json_schema', 'json_schema': {'name': 'travel_intent', 'schema': format_schema}},
            'temperature': 0, 'max_tokens': 120,
        }
        try:
            upstream = Request(f'http://127.0.0.1:{self.backend_port}/v1/chat/completions',
                               json.dumps(request).encode(), {'Content-Type': 'application/json'})
            with urlopen(upstream, timeout=12) as response:
                parsed = json.loads(response.read())['choices'][0]['message']['content']
            match = json.loads(parsed)
            if excerpt:
                quote = match['quote'].strip()
                return self.json_response(200, {'quote': quote if quote in text else ''})
            result = {'hints': [
                {'tag': hint['tag'], 'evidence': hint['evidence']}
                for hint in match['hints'][:4]
                if hint['tag'] in LABELS and 2 <= len(hint['evidence']) <= 80 and hint['evidence'] in text
            ]}
        except (URLError, TimeoutError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            return self.json_response(503, {'error': 'Local model unavailable'})
        self.json_response(200, result)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--port', type=int, default=8071)
    cli.add_argument('--model-port', type=int, default=18127)
    args = cli.parse_args()
    Handler.backend_port = args.model_port
    print(f'http://127.0.0.1:{args.port}/index.html?model=local', flush=True)
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        server.serve_forever()
