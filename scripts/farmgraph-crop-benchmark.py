"""Bounded AgriFieldNet ground-label benchmark, no deployment or 2026 crop inference.
Downloads public training chips only, groups fields by geographic blocks, compares
majority, logistic and random forest baselines. Keep source URLs and label IDs."""
import json,os,pathlib,hashlib,urllib.request,concurrent.futures as cf,collections
import numpy as np
import rasterio
from rasterio.warp import transform
from sklearn.model_selection import GroupKFold
from sklearn.metrics import accuracy_score,f1_score,confusion_matrix
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.dummy import DummyClassifier
import boto3
from botocore import UNSIGNED
from botocore.config import Config
ROOT=pathlib.Path(__file__).resolve().parents[1];out=ROOT/"farmgraph-crop-benchmark-evidence";out.mkdir(exist_ok=True)
base="https://data.source.coop/radiantearth/agrifieldnet-competition/"
prefix="agrifieldnet-competition/train_labels/"
s3=boto3.client("s3",endpoint_url="https://data.source.coop",config=Config(signature_version=UNSIGNED,connect_timeout=15,read_timeout=30,retries={"max_attempts":2}))
keys=[]
for page in s3.get_paginator("list_objects_v2").paginate(Bucket="radiantearth",Prefix=prefix):
    keys.extend(x["Key"] for x in page.get("Contents",[]))
fields=sorted(k for k in keys if k.endswith("_field_ids.tif"))
assert fields,"No public training field IDs"
keyset=set(keys);candidates=[]
for k in fields:
    parent,filename=k.rsplit("/",1);chip=filename.removesuffix("_field_ids.tif").split("_")[-1]
    labels=[x for x in keyset if x.startswith(parent+"/") and x.endswith(".tif") and x!=k and ("label" in x.rsplit("/",1)[-1] or "crop" in x.rsplit("/",1)[-1])]
    if len(labels)==1:candidates.append((chip,k,labels[0]))
assert candidates,"No paired crop label rasters"
# fixed hash ordering avoids selecting only lexically adjacent chips; bounded initial experiment.
candidates=sorted(candidates,key=lambda x:hashlib.sha256(x[0].encode()).hexdigest())[:180]
bands=["B02","B03","B04","B08","B05","B11"]
def read(url):
    with rasterio.open(url) as r:return r.read(1),r.transform,r.crs
def chip_rows(entry):
    chip,f,c=entry;fu="https://data.source.coop/radiantearth/"+f;cu="https://data.source.coop/radiantearth/"+c
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",GDAL_HTTP_TIMEOUT="25",GDAL_HTTP_CONNECTTIMEOUT="12"):
        fid,aff,crs=read(fu);label,at,ct=read(cu)
        if fid.shape!=label.shape or aff!=at or crs!=ct:raise ValueError("label grids not aligned")
        p=f"ref_agrifieldnet_competition_v1_source_{chip}";images=[]
        for b in bands:
            arr,t,cc=read(base+"source/"+p+"/"+p+"_"+b+"_10m.tif")
            if arr.shape!=fid.shape or t!=aff or cc!=crs:raise ValueError("band grid not aligned")
            images.append(arr.astype(float))
        stack=np.stack(images,axis=-1);rows=[]
        for id in np.unique(fid):
            if id<=0:continue
            mask=(fid==id)&(label>0)&np.isfinite(stack).all(axis=-1)&(stack>0).all(axis=-1)
            if mask.sum()<3:continue
            cls=np.unique(label[mask])
            if len(cls)!=1:continue
            yy,xx=np.where(mask);lon,lat=transform(crs,"EPSG:4326",[(aff*(float(xx.mean())+.5,float(yy.mean())+.5))[0]],[(aff*(float(xx.mean())+.5,float(yy.mean())+.5))[1]])
            values=np.median(stack[mask],axis=0)
            blue,green,red,nir,re,sw=values
            ratios=[(nir-red)/(nir+red),(nir-green)/(nir+green),(nir-re)/(nir+re),(nir-sw)/(nir+sw)]
            rows.append({"field":str(int(id)),"chip":chip,"label":int(cls[0]),"lon":lon[0],"lat":lat[0],"features":[*values.tolist(),*ratios],"pixels":int(mask.sum())})
        return rows
rows=[];failed=[]
with cf.ThreadPoolExecutor(max_workers=4) as pool:
    fs={pool.submit(chip_rows,x):x for x in candidates}
    for f in cf.as_completed(fs):
        try:r=f.result();rows.extend(r)
        except Exception as e:failed.append({"chip":fs[f][0],"error":str(e)[:160]})
# Exclude fields crossing chip boundaries rather than leak/duplicate them.
by=collections.defaultdict(list)
for r in rows:by[r["field"]].append(r)
rows=sorted([a[0] for a in by.values() if len(a)==1],key=lambda r:r["field"])
print("CHIPS",len(candidates),"FAILED",len(failed),"FIELDS",len(rows),flush=True)
assert len(rows)>=100,"Insufficient labelled fields"
X=np.asarray([r["features"] for r in rows]);y=np.asarray([r["label"] for r in rows]);groups=np.asarray([f"{int(np.floor(r['lon']/.5))}:{int(np.floor(r['lat']/.5))}" for r in rows])
assert len(set(groups))>=5,"Insufficient spatial blocks"
models={"majority":lambda:DummyClassifier(strategy="most_frequent"),"logistic":lambda:make_pipeline(StandardScaler(),LogisticRegression(max_iter=1000,class_weight="balanced",random_state=42)),"forest":lambda:RandomForestClassifier(n_estimators=150,min_samples_leaf=3,class_weight="balanced",random_state=42,n_jobs=2)}
labels=sorted(set(y.tolist()));folds=[]
for i,(tr,te) in enumerate(GroupKFold(n_splits=5).split(X,y,groups)):
    assert not set(groups[tr])&set(groups[te])
    assert not {rows[j]["field"] for j in tr}&{rows[j]["field"] for j in te}
    res={}
    for name,make in models.items():
        m=make();m.fit(X[tr],y[tr]);pred=m.predict(X[te]);res[name]={"accuracy":float(accuracy_score(y[te],pred)),"macroF1":float(f1_score(y[te],pred,labels=labels,average="macro",zero_division=0)),"confusion":confusion_matrix(y[te],pred,labels=labels).tolist()}
    folds.append({"fold":i,"train":len(tr),"test":len(te),"heldBlocks":sorted(set(groups[te])),"metrics":res})
report={"source":base,"doi":"10.34911/rdnt.wu92p1","license":"CC-BY-4.0","scope":"Historical composite field classification benchmark; not 2026 transfer validation. Fixed geographic block split, not independent state/season validation. Native source band values; no assumed correspondence with C1 current reflectance.","chipsRequested":len(candidates),"failed":failed,"fields":len(rows),"blocks":len(set(groups)),"labels":labels,"classCounts":dict(collections.Counter(map(int,y))),"features":bands+["NDVI","GNDVI","NDRE","NDMI"],"folds":folds,"meanMacroF1":{k:float(np.mean([f["metrics"][k]["macroF1"] for f in folds])) for k in models},"releaseGate":{"operational":False,"reason":"No independently validated Rajasthan 2026 labels or temporal transfer test"}}
(out/"crop-benchmark.json").write_text(json.dumps(report,indent=2)+"\n")
print("BENCHMARK",json.dumps({k:report[k] for k in ["fields","blocks","classCounts","meanMacroF1","releaseGate"]}),flush=True)
