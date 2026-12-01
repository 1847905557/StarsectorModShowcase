"""计算「设计取向」图表用的指数：每部署点折算，各舰级先与中线技术同级均值相比，再取四个舰级平均（中线技术 = 100）。
用法: python -I tools/calc_index.py
样本舰船见 T；数据读取原版与 Mod 的 ship_data.csv（路径写在下方）。
"""
import csv,sys,io,statistics as st
V={r['id']:r for r in csv.DictReader(open('D:/MyItems/Starsector/starsector-core/data/hulls/ship_data.csv',encoding='utf-8-sig')) if r.get('id')}
M={r['id']:r for r in csv.DictReader(open('D:/MyItems/Starsector/mods/Polaris_Prime/data/hulls/ship_data.csv',encoding='utf-8-sig')) if r.get('id')}
T={
 '低端技术':{'F':['lasher','vanguard','hound'],'D':['enforcer','manticore'],'C':['dominator','eradicator'],'K':['onslaught','legion','retribution']},
 '中线技术':{'F':['brawler','centurion','vigilance'],'D':['hammerhead','sunder'],'C':['falcon','eagle','champion'],'K':['conquest','pegasus']},
 '高新技术':{'F':['wolf','tempest','hyperion','scarab'],'D':['medusa','shrike'],'C':['aurora','fury','apogee'],'K':['paragon','odyssey']},
 '天青工艺':{'F':['PLSP_meteoroid','PLSP_crescent','PLSP_quadrant','PLSP_facula','PLSP_evolution'],'D':['PLSP_lightcone','PLSP_penumbra','PLSP_corona','PLSP_aberration','PLSP_blazar','PLSP_magnitude','PLSP_octant'],'C':['PLSP_gravastar','PLSP_spectrum','PLSP_heliumflash','PLSP_collapse','PLSP_celestialobjectscholar'],'K':['PLSP_transit','PLSP_flocculus','PLSP_meridian','PLSP_horizon','PLSP_axis']},
}
f=lambda r,k: float(r[k])
MET={
 'cap':lambda r:f(r,'max flux')/f(r,'supplies/mo'),
 'dis':lambda r:f(r,'flux dissipation')/f(r,'supplies/mo'),
 'ratio':lambda r:f(r,'flux dissipation')/f(r,'max flux'),
 'armor':lambda r:f(r,'armor rating')/f(r,'supplies/mo'),
 'hp':lambda r:f(r,'hitpoints')/f(r,'supplies/mo'),
 'spd':lambda r:f(r,'max speed'),
}
def mean(tech,size,m):
    src=M if tech=='天青工艺' else V
    return st.mean(MET[m](src[i]) for i in T[tech][size])
for tech in T:
    for i in sum(T[tech].values(),[]):
        src=M if tech=='天青工艺' else V
        assert i in src, i
out={}
for tech in T:
    out[tech]={m:round(st.mean(100*mean(tech,s,m)/mean('中线技术',s,m) for s in 'FDCK')) for m in MET}
    out[tech]['_ratio_abs']=round(100*st.mean(mean(tech,s,'ratio') for s in 'FDCK'),1)

if __name__ == '__main__':
    sys.stdout=io.TextIOWrapper(sys.stdout.buffer,encoding='utf-8')
    for tech in out: print(tech, out[tech])
