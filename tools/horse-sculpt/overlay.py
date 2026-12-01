import sys
from PIL import Image
t=sys.argv[1];ph=Image.open('/mnt/user-data/uploads/24a1d7db-image.jpg').convert('RGBA');r=Image.open(f'{t}_ortho.png').convert('RGBA')
a=r.split()[3].point(lambda v:int(v*.55));r.putalpha(a);ph.alpha_composite(r);ph.convert('RGB').save(f'{t}_overlay.jpg',quality=85)
