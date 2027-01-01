"""Деплой прокси в Vercel через REST API: VERCEL_TOKEN=... python3 proxy/deploy.py"""
import json, os, pathlib, urllib.request
root = pathlib.Path(__file__).parent
files = [{"file": str(p.relative_to(root)), "data": p.read_text()} for p in root.rglob('*') if p.is_file() and p.suffix in ('.js', '.json')]
body = {"name": "pitanie-ai", "project": "pitanie-ai", "target": "production", "files": files, "projectSettings": {"framework": None}}
req = urllib.request.Request('https://api.vercel.com/v13/deployments?skipAutoDetectionConfirmation=1', data=json.dumps(body).encode(),
                             headers={'Authorization': 'Bearer ' + os.environ['VERCEL_TOKEN'], 'Content-Type': 'application/json'})
r = json.load(urllib.request.urlopen(req))
print(r.get('url'), r.get('readyState'), r.get('alias'))
