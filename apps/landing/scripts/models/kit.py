"""Paints the kit: body colour + region mask + normal map, and the head atlas.

kit-color.webp   skin and boots in colour, fabric as neutral shading
kit-mask.webp    R shirt and socks, G shorts, B trim: tinted per player in the shader
Usage: python kit.py <downloads> <out dir>
"""
import sys, colorsys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
D,O=sys.argv[-2],sys.argv[-1]
S=2048; k=S/900
src=Image.open(f"{D}/avatars/m300_body_color.tga").convert("RGB").resize((S,S))
rgb=np.asarray(src).astype(np.float32)/255
nor=np.asarray(Image.open(f"{D}/avatars/m300_body_normal.tga").convert("RGB").resize((S,S))).astype(np.float32)/255*2-1
Y,X=np.mgrid[0:S,0:S]/k
mx,mn=rgb.max(2),rgb.min(2); sat=(mx-mn)/np.maximum(mx,1e-3)
left,right=X<258,X>642
column=left|right
shorts=((column&(Y<186))|(((X>236)&(X<322)|(X>578)&(X<664))&(Y<274)&~((X>300)&(X<600)&(Y>10)&(X>312)&(X<588))))
shorts|=((X>238)&(X<312)|(X>588)&(X<662))&(Y<272)
socks=((X<236)|(X>665))&(Y>279)&(Y<514)
skin=(column&(Y>=186)&(Y<=279))|(((X<268)|(X>634))&(Y>526))
boots=((X>188)&(X<352)|(X>548)&(X<712))&(Y>626)&((X<296)|(X>604)|(Y>776))
grey=(sat<0.14)&(Y>520)&(Y<570)&(((X>200)&(X<268))|((X>632)&(X<700)))
skin&=~((sat<0.16)&boots)&~grey
boots&=~skin
shirt=~(shorts|socks|skin|boots)
# Fabric shading from the folds in the normal map: light from the collar, darker in the creases.
blur=lambda a,r:np.asarray(Image.fromarray(np.uint8(np.clip(a,0,1)*255)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255
gx=np.gradient(nor[...,0],axis=1); gy=np.gradient(nor[...,1],axis=0)
crease=blur(0.5-(gx-gy)*6,3)*2-1
shade=np.clip(0.86+crease*0.55+blur(nor[...,2]*0.5+0.5,2)*0.14-0.07,0.45,1)
weave=((np.sin(X*k*1.6)*np.sin(Y*k*1.6))*0.012)
fabric=np.clip(shade+weave,0,1)
# Trim: collar and raglan lines were painted red in the source; cuffs, hems and sock bands are added.
red=(rgb[...,0]>0.42)&(rgb[...,1]<0.32)&(sat>0.7)
cuff=red&(Y>520)&(Y<575)&(X>200)&(X<700)
skin&=~cuff; shirt|=cuff
chest=(X>380)&(X<520)&(Y>535)&(Y<612)
trim=red&(shirt|shorts)&~chest
trim|=(blur(trim.astype(np.float32),2.2)>0.42)&(shirt|shorts)
trim|=shorts&((np.abs(X-128)<9)|(np.abs(X-772)<9))&(Y>20)
trim|=socks&(((Y>300)&(Y<322))|((Y>334)&(Y<342)))
# Tonal hoops on the shirt, so the home kit is not one flat colour.
body=shirt&(X>250)&(X<650)
hoop=(np.sin((X-450)/900*np.pi*2*15)>0.0)
fabric=np.where(body&hoop,fabric*0.93,fabric)
mask=np.zeros((S,S,3),np.float32)
mask[...,0]=(shirt|socks)&~trim; mask[...,1]=shorts&~trim; mask[...,2]=trim
# The chest: the FootConnect wordmark, in the trim colour.
def stamp(text,cx,cy,size,flip=False):
    im=Image.new("L",(S,S),0); d=ImageDraw.Draw(im)
    f=ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf",int(size*k))
    t=Image.new("L",(int(400*k),int(90*k)),0); ImageDraw.Draw(t).text((t.width/2,t.height/2),text,255,font=f,anchor="mm")
    t=t.resize((int(t.width*0.78),t.height))
    if flip: t=t.rotate(180)
    im.paste(t,(int(cx*k-t.width/2),int(cy*k-t.height/2)),t)
    return np.asarray(im).astype(np.float32)/255
word=stamp("FOOTCONNECT",450,570,25)*body
mask*= (1-word)[...,None]; mask[...,2]=np.maximum(mask[...,2],word)
painted=mask.sum(2)>0.02
color=np.where(painted[...,None],fabric[...,None],rgb)
# Lift the skin slightly and take the painted highlights out: the floodlights light it now.
color=np.where(skin[...,None],np.clip(rgb*1.04,0,1),color)
im=lambda a:Image.fromarray(np.uint8(np.clip(a,0,1)*255))
im(color).resize((1024,1024),Image.LANCZOS).save(f"{O}/kit-color.webp",quality=82,method=6)
im(mask).resize((1024,1024),Image.LANCZOS).save(f"{O}/kit-mask.webp",quality=80,method=6)
im(nor*0.5+0.5).resize((1024,1024),Image.LANCZOS).save(f"{O}/kit-normal.webp",quality=78,method=6)
# ---- Heads: eight faces in one 4x2 atlas; prints the skin tone of each as a multiple of the body's ----
heads=["avatars/m021","avatars/m301","avatars/m300","heads/A12_m007","heads/A20_m027","heads/A07_m013","heads/A10_m024","heads/A04_m006"]
atlas=Image.new("RGB",(2048,1024))
lin=lambda a:np.where(a<=0.04045,a/12.92,((a+0.055)/1.055)**2.4)
knee=lin(rgb[(Y>205)&(Y<262)&(X>40)&(X<210)]).mean(0)
for i,h in enumerate(heads):
    t=Image.open(f"{D}/{h}_head_color.tga").convert("RGB").resize((512,512),Image.LANCZOS)
    atlas.paste(t,((i%4)*512,(i//4)*512))
    a=np.asarray(t).astype(np.float32)/255
    cheek=lin(a[150:185,205:307].reshape(-1,3)).mean(0)
    print("TONE",h,[round(float(x),3) for x in cheek/knee])
atlas.save(f"{O}/heads.webp",quality=82,method=6)
