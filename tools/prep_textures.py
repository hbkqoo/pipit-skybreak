# 把下載的 CC0 PBR 貼圖打包成遊戲用格式：*_c.jpg 顏色、*_n.jpg 法線、*_m.jpg (R=AO G=Rough B=Metal)；並把葉片合成為叢/藤蔓 atlas
import sys,os,random,math
import numpy as np
from PIL import Image,ImageFilter,ImageDraw
def label(m):
    # 在 256² 縮圖上做 BFS 連通標記，回傳放大後的標籤與外框（不依賴 scipy）
    q=m.shape[0]//256;sm=m[:256*q,:256*q].reshape(256,q,256,q).max((1,3));lab=np.zeros((256,256),int);n=0;sl=[]
    for y in range(256):
        for x in range(256):
            if sm[y,x] and not lab[y,x]:
                n+=1;st=[(y,x)];lab[y,x]=n;b=[y,y,x,x]
                while st:
                    a,c=st.pop();b=[min(b[0],a),max(b[1],a),min(b[2],c),max(b[3],c)]
                    for u,v in((a+1,c),(a-1,c),(a,c+1),(a,c-1)):
                        if 0<=u<256 and 0<=v<256 and sm[u,v] and not lab[u,v]: lab[u,v]=n;st.append((u,v))
                sl.append((slice(b[0]*q,b[1]*q+q),slice(b[2]*q,b[3]*q+q)))
    return np.repeat(np.repeat(lab,q,0),q,1),sl
SRC,OUT=sys.argv[1],sys.argv[2]
def acg(name,res,out,size):
    d=f'{SRC}/x/{name}_{res}/{name}_{res}-JPG_'
    L=lambda s,m,df: Image.open(d+s+'.jpg').convert(m).resize((size,size),Image.LANCZOS) if os.path.exists(d+s+'.jpg') else Image.new(m,(size,size),df)
    L('Color','RGB',0).save(f'{OUT}/{out}_c.jpg',quality=88)
    L('NormalGL','RGB',0).save(f'{OUT}/{out}_n.jpg',quality=90)
    ao=L('AmbientOcclusion','L',255);r=L('Roughness','L',200);m=L('Metalness','L',0)
    Image.merge('RGB',(ao,r,m)).save(f'{OUT}/{out}_m.jpg',quality=88)
def ph(name,out,size):
    d=f'{SRC}/ph/{name}_'
    for s,o in(('diff','c'),('nor_gl','n'),('arm','m')):
        Image.open(d+s+'.jpg').convert('RGB').resize((size,size),Image.LANCZOS).save(f'{OUT}/{out}_{o}.jpg',quality=88)
acg('PaintedMetal012','2K','paint',2048);acg('PaintedMetal013','2K','rustpaint',2048)
acg('PaintedMetal004','1K','scratch',1024)
acg('Rock030','2K','cliff',2048);acg('Rock051','2K','strata',2048);acg('Rock063','1K','mossrock',1024)
acg('Moss002','1K','moss',1024);acg('Grass005','1K','grass',1024);acg('Ground037','1K','ground',1024)
acg('Rubber004','1K','rubber',512);acg('Fabric045','1K','fabric',1024);acg('Rust004','1K','rust',1024)
ph('asphalt_02','asphalt',2048);ph('concrete_floor_worn_001','concrete',1024);ph('metal_plate_02','plate',1024);ph('concrete_moss','concmoss',1024)
# ---------- leaves
random.seed(7);np.random.seed(7)
def cut(name,minarea=2500):
    d=f'{SRC}/x/{name}_1K/{name}_1K-JPG_'
    c=np.array(Image.open(d+'Color.jpg').convert('RGB'));o=np.array(Image.open(d+'Opacity.jpg').convert('L'))
    lab,sls=label(o>100);res=[]
    for i,sl in enumerate(sls):
        m=(lab[sl]==i+1)&(o[sl]>20)
        if m.sum()<minarea: continue
        rgba=np.dstack([c[sl],np.where(m,o[sl],0)]).astype(np.uint8)
        res.append(Image.fromarray(rgba,'RGBA'))
    print(name,len(res),[r.size for r in res][:8]);return res
ivy=cut('LeafSet029')+cut('LeafSet017');heart=cut('LeafSet023');leaf=cut('LeafSet024');lime=cut('LeafSet014')
blades=cut('Foliage001',1200);daisy=cut('FlowerSet001',1200)
def tint(im,b,sat=1.0,hue=(1,1,1)):
    a=np.array(im).astype(np.float32);g=a[...,:3].mean(-1,keepdims=True)
    a[...,:3]=np.clip((g+(a[...,:3]-g)*sat)*b*np.array(hue),0,255);return Image.fromarray(a.astype(np.uint8),'RGBA')
def paste(dst,im,x,y,size,rot,b,hue=(1,1,1),sx=1.0):
    k=size/max(im.size);im=im.resize((max(2,int(im.width*k*sx)),max(2,int(im.height*k))),Image.LANCZOS).rotate(rot,expand=True,resample=Image.BICUBIC)
    im=tint(im,b,1.05,hue);px,py=int(x-im.width/2),int(y-im.height/2)
    sh=Image.new('RGBA',im.size,(0,0,0,0));al=im.split()[3].filter(ImageFilter.GaussianBlur(max(1,size/18)))
    # 葉片落影只壓暗下方已有的葉子
    lay=Image.new('L',dst.size,0);lay.paste(al.point(lambda v:int(v*.5)),(px+int(size*.05),py+int(size*.09)))
    a=np.array(dst).astype(np.float32);l=np.array(lay)[...,None]/255.;a[...,:3]*=(1-l);dst.paste(Image.fromarray(a.astype(np.uint8),'RGBA'))
    tmp=Image.new('RGBA',dst.size,(0,0,0,0));tmp.paste(im,(px,py));dst.alpha_composite(tmp)
def cluster(S,leaves,n,sz,shape='round',hue=(1,1,1),b0=.45,b1=1.05):
    im=Image.new('RGBA',(S,S),(0,0,0,0))
    for i in range(n):
        t=i/n;a=random.uniform(0,2*math.pi);r=(random.random()**.55)*(S*.5-sz*.55)*(1-.12*t)
        x=S/2+math.cos(a)*r;y=S/2+math.sin(a)*r*(.92)
        rot=-math.degrees(a)-90+random.uniform(-45,45)
        paste(im,random.choice(leaves),x,y,sz*random.uniform(.7,1.15),rot,b0+(b1-b0)*t**.7*random.uniform(.85,1.1),hue)
    return im
def strand(W,H,leaves,n,sz,hue=(1,1,1)):
    im=Image.new('RGBA',(W,H),(0,0,0,0));d=ImageDraw.Draw(im)
    for k in range(4):
        x0=W/2+random.uniform(-W*.22,W*.22);pts=[(x0+math.sin(y/H*random.uniform(5,8)+k)*W*.07,y) for y in range(0,int(H*random.uniform(.6,.97)),12)]
        d.line(pts,fill=(70,62,34,255),width=4)
    for i in range(n):
        t=i/n;y=(random.random()**1.25)*(H-sz);w=(W*.5-sz*.45)*(1-.72*(y/H)**1.2)
        x=W/2+random.uniform(-w,w)
        paste(im,random.choice(leaves),x,y+sz*.5,sz*random.uniform(.6,1.1),random.uniform(-60,60)+180,.5+.6*t,hue)
    return im
def wisteria(W,H,n):
    im=Image.new('RGBA',(W,H),(0,0,0,0));cols=[(150,96,214),(178,128,236),(124,70,190),(206,168,248),(140,84,220)]
    for i in range(n):
        t=i/n;y=random.random()**.8*(H*.95-30)+18;w=(W*.40)*(1-(y/H)**1.6)+6;x=W/2+random.gauss(0,.45)*w
        s=random.uniform(16,30)*(1.1-.5*y/H);c=random.choice(cols);b=.55+.55*t
        p=Image.new('RGBA',(64,64),(0,0,0,0));dd=ImageDraw.Draw(p);cc=tuple(int(min(255,v*b)) for v in c)
        dd.ellipse((8,4,56,40),fill=cc+(255,));dd.ellipse((18,28,46,62),fill=tuple(int(v*.72) for v in cc)+(255,));dd.ellipse((26,14,38,28),fill=(250,240,190,255))
        p=p.resize((int(s),int(s)),Image.LANCZOS).rotate(random.uniform(-70,70),expand=True,resample=Image.BICUBIC)
        im.alpha_composite(p,(int(max(0,min(W-p.width,x-p.width/2))),int(max(0,min(H-p.height,y-p.height/2)))))
    return im
def tuft(S):
    im=Image.new('RGBA',(S,S),(0,0,0,0))
    for i in range(46):
        t=i/46;b=random.choice(blades);h=S*random.uniform(.55,.98);k=h/b.height
        x=S/2+random.gauss(0,.16)*S;q=b.resize((max(6,int(b.width*k*.9)),int(h)),Image.LANCZOS)
        ang=(S/2-x)/S*70+random.uniform(-12,12);q=tint(q,.5+.6*t,1.1,(1,1.08,.8)).rotate(ang,expand=True,resample=Image.BICUBIC)
        im.alpha_composite(q,(int(max(0,min(S-q.width,x-q.width/2))),max(0,S-q.height+random.randint(0,6)))) if q.width<S and q.height<=S else None
    return im
A=Image.new('RGBA',(2048,2048),(0,0,0,0))
G=(1.0,1.06,.78)
A.paste(cluster(1024,leaf+lime,330,150,hue=G),(0,0))
A.paste(cluster(512,ivy,130,104,hue=(1,1,.85)),(1024,0));A.paste(cluster(512,ivy,150,86,hue=(.92,1.0,.8)),(1536,0))
A.paste(cluster(512,heart,110,110,hue=(.92,1,.8)),(1024,512));A.paste(cluster(512,lime+leaf,170,84,hue=(1.05,1.08,.7)),(1536,512))
for k in range(4): A.paste(strand(256,1024,[ivy,heart,ivy,leaf][k],120,[62,58,52,56][k],hue=(1,1.03,.8)),(k*256,1024))
A.paste(wisteria(256,1024,520),(1024,1024));A.paste(wisteria(256,1024,420),(1280,1024))
A.paste(tuft(512),(1536,1024))
D=Image.new('RGBA',(512,512),(0,0,0,0))
for i in range(4):
    q=daisy[i%len(daisy)];k=236/max(q.size);q=q.resize((int(q.width*k),int(q.height*k)),Image.LANCZOS);D.alpha_composite(q,(i%2*256+(256-q.width)//2,i//2*256+(256-q.height)//2))
A.paste(D,(1536,1536))
A.paste((255,255,255,255),(0,0,56,56)) # 不透明白塊：給樹幹用，顏色由頂點色決定
# 顏色往外擴張避免 mipmap 黑邊
a=np.array(A);m=a[...,3]>40
for it in range(40):
    if m.all(): break
    st=2 if it>8 else 1
    for ax,sh in((0,st),(0,-st),(1,st),(1,-st)):
        r=np.roll(a[...,:3],sh,ax);rm=np.roll(m,sh,ax)&~m;a[...,:3][rm]=r[rm];m=m|rm
a[...,:3][~m]=(70,92,36)
Image.fromarray(a,'RGBA').save(f'{OUT}/foliage.webp',quality=90,method=4,exact=True)
Image.fromarray(a,'RGBA').resize((1024,1024)).convert('RGBA').save('/tmp/pipit_tex/fol.png')
