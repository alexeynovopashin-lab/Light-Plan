# Варианты записаны ДО просмотра оценок снимков. Точки: 0,50,100,150,200,300,400 км в сторону солнца.
import math
bell=lambda x,c,w: math.exp(-((x-c)/w)**2)
gapf=lambda low: 1 if low<=20 else .05 if low>=70 else 1-(low-20)/50*.95
canvas=lambda hi,md: 30+45*bell(hi,50,30)+25*bell(md,45,30)
hum=lambda h: max(0,h-70)*.6
clip=lambda s: max(0,min(100,s))
mean=lambda a: sum(a)/len(a)
# p: список по точкам (low,mid,high,rh)
def f_now(p):   l,m,h,r=p[0]; return clip(canvas(h,m)*gapf(l)-hum(r))
def f_nohum(p): l,m,h,r=p[0]; return clip(canvas(h,m)*gapf(l))
def f_dir(p):   # горизонт — по 50/100/150 вместо места; полотно — над местом
    l,m,h,r=p[0]; return clip(canvas(h,m)*gapf(mean([p[i][0] for i in(1,2,3)]))-hum(r))
def f_mix(p):   # горизонт по точкам к солнцу, низкие над местом закрывают вид наполовину
    l,m,h,r=p[0]; return clip(canvas(h,m)*gapf(mean([p[i][0] for i in(1,2,3)]))*(1-.5*l/100)-hum(r))
def f_wide(p):  # полотно — среднее места и 50 км, горизонт 50–200
    h=mean([p[0][2],p[1][2]]);m=mean([p[0][1],p[1][1]]);return clip(canvas(h,m)*gapf(mean([p[i][0] for i in(1,2,3,4)]))*(1-.5*p[0][0]/100))
def f_ray(p):   # луч: полотно высоких (8 км) режут низкие и средние на 150–300 км, средних (4 км) — низкие на 100–200
    low=[x[0]/100 for x in p];mid=[x[1]/100 for x in p]
    Th=(1-mean([low[3],low[4],low[5]]))*(1-.7*mean([mid[4],mid[5]]));Tm=1-mean([low[2],low[3],low[4]])
    see_h=(1-low[0])*(1-.7*mid[0]);see_m=1-low[0]
    # часть неба видна к горизонту: берём лучшее из места и 50 км
    see_h=max(see_h,.6*(1-low[1])*(1-.7*mid[1]));see_m=max(see_m,.6*(1-low[1]))
    H=max(p[0][2],p[1][2])/100;M=max(p[0][1],p[1][1])/100
    return clip(25*Tm*see_m+55*min(1,H*1.4)*Th*see_h+45*min(1,M*1.6)*Tm*see_m)

# Добавлены ПОСЛЕ просмотра первой части; честная проверка — только на снимках, которых не было в seen.json
plat=lambda x: min(1,x/50)
def f_plat(p):  # как сейчас, но сплошные высокие облака не штраф
    l,m,h,r=p[0]; return clip((30+45*plat(h)+25*bell(m,45,30))*gapf(l)-hum(r))
def f_plat2(p): # то же + низкие: берём более свободное из места и среднего 50–150 (окно у горизонта)
    l,m,h,r=p[0]; w=min(l,mean([p[i][0] for i in(1,2,3)])+.3*l); return clip((30+45*plat(h)+25*bell(m,45,30))*gapf(w))
ALL=dict(plat=f_plat,plat2=f_plat2,now=f_now,nohum=f_nohum,dir=f_dir,mix=f_mix,wide=f_wide,ray=f_ray)
if __name__=='__main__':
    P=[(100,85,100,79),(33,8,100,75),(0,0,100,75),(0,0,100,75),(0,0,100,75),(0,0,85,75),(0,0,33,75)]
    print('Томск 17.11, 10:00 UTC:',{k:round(f(P)) for k,f in ALL.items()})
