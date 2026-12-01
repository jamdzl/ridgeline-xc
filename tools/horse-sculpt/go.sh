#!/bin/sh
# build the field, render clay views, and compose them next to the v0 baseline: ./go.sh v1
set -e
python3 ${ANAT:-anatomy2}.py
python3 render.py -- $1 2>&1 | grep -E "verts|Error" || true
python3 - "$1" <<'PY'
import sys
from PIL import Image
t=sys.argv[1];n=['side','front34','rear34','head','legs']
c=Image.new('RGB',(1600,1200),'white')
for i,x in enumerate(n):
    a=Image.open('v0_%s.png'%x).resize((400,300));b=Image.open('%s_%s.png'%(t,x)).resize((400,300))
    c.paste(a,((i%2)*800,(i//2)*300));c.paste(b,((i%2)*800+400,(i//2)*300))
c.save('%s_vs.png'%t)
PY
