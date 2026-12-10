#!/usr/bin/env python3
"""One image edit through the `lh` CLI.
usage: generate.py <out.png> <prompt> <imageUrl> [extra k=v ...]   (model: $NB_MODEL, default gemini-nano-banana-3:image)"""
import json,os,subprocess,sys
out,prompt,url=sys.argv[1:4]
extra=[x for kv in sys.argv[4:] for x in ('--param',kv)]
cmd=['lh','generate','image',prompt,'-m',os.environ.get('NB_MODEL','gemini-nano-banana-3:image'),'-p','lobehub','--param','imageUrls='+json.dumps([url]),*extra,'--json']
r=subprocess.run(cmd,capture_output=True,text=True,timeout=180)
try: g=json.loads(r.stdout)['data']['generations'][0]
except Exception: print(out,'submit failed',(r.stdout+r.stderr)[:200].replace('\n',' ')); sys.exit(1)
d=subprocess.run(['lh','generate','download',g['id'],g['asyncTaskId'],'-o',out],capture_output=True,text=True,timeout=400)
print(out,(d.stdout+d.stderr).strip().split('\n')[-1][:120])
