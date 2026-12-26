# PROTOTYPE helper: writes a one-file copy of index.html, images included, to the path given.
import base64, json, os, sys
here = os.path.dirname(os.path.abspath(__file__)); f = lambda n: os.path.join(here, n)
s = open(f('index.html'), encoding='utf8').read()
imgs = {n: 'data:image/%s;base64,' % ('png' if n.endswith('png') else 'jpeg') + base64.b64encode(open(f('img/' + n), 'rb').read()).decode() for n in os.listdir(f('img'))}
s = s.replace('src="img/${p.img}"', 'src="${IMG[p.img]}"').replace('src="img/sb-icon.png"', 'src="\'+IMG["sb-icon.png"]+\'"')
s = s.replace('const gh=', 'const IMG=' + json.dumps(imgs) + ';\nconst gh=', 1)
assert 'src="img/' not in s
open(sys.argv[1], 'w', encoding='utf8').write(s)
