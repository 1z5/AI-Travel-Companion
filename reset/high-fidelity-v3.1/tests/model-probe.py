"""Run three forms of public synthetic input against the actual loopback model."""
import json
import sys
from time import perf_counter
from urllib.request import Request, urlopen

port = int(sys.argv[1]) if len(sys.argv)>1 else 8071
profile = sys.argv[2] if len(sys.argv)>2 else 'Qwen2.5-0.5B'
origin = f'http://127.0.0.1:{port}'
cases = [
    ('否定优先','intent','我不喜欢咖啡，不想去高处，只想散步',{'散步'}),
    ('不要把条件句写成愿望','intent','如果下雨就不去高处。我只想去看展',{'文化'}),
    ('识别暗示的具体体验','intent','想逛逛巷子里的黑胶唱片店',{'购物','生活','文化'}),
    ('用户只给费用','intent','我总预算5000日元，单次上限800日元',set()),
    ('局部修改而非长期偏好','intent','把这个地方移到明天，今天想少走一点',set()),
    ('材料原话摘录','excerpt','拍照课 18:10 签到，18:30 开始。想拍一扇一扇亮起的城市。',None),
]
for label, task, text, expected in cases:
    req=Request(origin+'/api/'+task,json.dumps({'text':text}).encode(),
                {'Origin':origin,'Content-Type':'application/json'})
    start=perf_counter()
    with urlopen(req,timeout=20) as response:
        result=json.load(response)
    actual={hint['tag'] for hint in result.get('hints',[])}
    good=(actual==expected if len(expected or [])<=1 else bool(actual) and actual<=expected) if expected is not None else result.get('quote','') in text and '想拍' in result.get('quote','') and '18:' not in result.get('quote','')
    if label=='否定优先':
        good=good and any('散步' in hint['evidence'] for hint in result.get('hints',[]))
    print(json.dumps({'model':profile,'case':label,'input':text,'result':result,'meets_sample':good,'seconds':round(perf_counter()-start,2)},ensure_ascii=False),flush=True)
