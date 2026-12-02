from PIL import Image,ImageDraw,ImageFilter
from pathlib import Path
src=Image.open('website/dist/leslie-emily.jpeg').convert('RGB')
root=Path('website/.private/participants')
root.mkdir(parents=True,exist_ok=True)
output=Path('website/dist/images/people')
output.mkdir(parents=True,exist_ok=True)
# Trace existing illustrated heads; no facial pixels are generated or repainted.
profiles={
'leslie':{'box':(75,110,775,810),'outline':[(250,420),(263,360),(277,305),(291,270),(299,247),(290,225),(324,231),(332,202),(355,215),(372,185),(389,205),(399,177),(417,194),(454,187),(491,195),(527,212),(562,240),(582,271),(594,307),(594,350),(596,380),(592,410),(590,443),(593,470),(584,515),(570,558),(548,604),(524,641),(502,669),(487,681),(486,736),(518,784),(546,810),(161,810),(224,690),(286,642),(285,597),(269,550),(251,500)],'color':(222,236,240)},
'emily':{'box':(390,430,990,1030),'outline':[(511,711),(520,654),(534,602),(559,563),(572,526),(622,510),(645,500),(666,490),(687,487),(707,479),(720,475),(754,484),(788,506),(825,529),(854,556),(885,600),(908,650),(924,706),(944,763),(964,832),(991,904),(999,1035),(528,1035),(539,969),(555,936),(575,908),(571,891),(551,866),(534,838),(520,807),(510,765)],'color':(239,231,219)}
}
canvas=Image.new('RGB',(820,430),'#faf8f0');draw=ImageDraw.Draw(canvas)
for i,(name,p) in enumerate(profiles.items()):
 mask=Image.new('L',src.size);ImageDraw.Draw(mask).polygon(p['outline'],fill=255);mask=mask.filter(ImageFilter.GaussianBlur(1.1))
 bg=Image.new('RGB',src.size,p['color']);composite=Image.composite(src,bg,mask)
 crop=composite.crop(p['box']).resize((384,384),Image.Resampling.LANCZOS)
 crop.save(root/(name+'-profile.png'))
 crop.save(output/(name+'-profile-v1.webp'),'WEBP',quality=92,method=6)
 circle=Image.new('L',(384,384));ImageDraw.Draw(circle).ellipse((1,1,382,382),fill=255)
 canvas.paste(crop,(i*410+12,12),circle);draw.text((i*410+12,405),name,fill='#222b24')
canvas.save(root/'portrait-review.png')
