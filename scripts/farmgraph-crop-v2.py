"""Bounded AgriFieldNet ground-label benchmark, no deployment or 2026 crop inference.
Downloads public training chips only, groups fields by geographic blocks, compares
majority, logistic and random forest baselines. Keep source URLs and label IDs."""
import json,os,pathlib,hashlib,urllib.request,concurrent.futures as cf,collections
import numpy as np
import rasterio
from rasterio.warp import transform
from sklearn.model_selection import GroupKFold
from sklearn.metrics import accuracy_score,f1_score,confusion_matrix,classification_report
from sklearn.ensemble import RandomForestClassifier,ExtraTreesClassifier,HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.dummy import DummyClassifier
import boto3
from botocore import UNSIGNED
from botocore.config import Config
ROOT=pathlib.Path(__file__).resolve().parents[1];out=ROOT/"farmgraph-crop-v2-evidence";out.mkdir(exist_ok=True)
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
    label_key=k.removesuffix("_field_ids.tif")+".tif"
    if label_key in keyset:candidates.append((chip,k,label_key))
assert candidates,"No paired crop label rasters"
# fixed hash ordering avoids selecting only lexically adjacent chips; bounded initial experiment.
candidates=sorted(candidates,key=lambda x:hashlib.sha256(x[0].encode()).hexdigest())[:720]
bands=["B02","B03","B04","B08","B05","B11","B06","B07","B8A","B12"]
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
            blue,green,red,nir,re,sw=values[:6]
            ratios=[(nir-red)/(nir+red),(nir-green)/(nir+green),(nir-re)/(nir+re),(nir-sw)/(nir+sw)]
            pixels=stack[mask]; q=np.percentile(pixels,[25,75],axis=0); spread=(q[1]-q[0])/(np.abs(values)+1e-9)
            # Field-level spectral distribution features, no coordinates as predictors.
            ix=np.stack([(pixels[:,3]-pixels[:,j])/(pixels[:,3]+pixels[:,j]) for j in [2,1,4,5,6,7,9]],axis=1)
            rich=[*values.tolist(),*ratios,*spread.tolist(),*np.percentile(ix,[25,50,75],axis=0).ravel().tolist()]
            rows.append({"field":str(int(id)),"chip":chip,"label":int(cls[0]),"lon":lon[0],"lat":lat[0],"features":rich,"baseline":[*values[:6].tolist(),*ratios],"pixels":int(mask.sum())})
        return rows
rows=[];failed=[]
with cf.ThreadPoolExecutor(max_workers=6) as pool:
    fs={pool.submit(chip_rows,x):x for x in candidates}
    for f in cf.as_completed(fs):
        try:r=f.result();rows.extend(r)
        except Exception as e:failed.append({"chip":fs[f][0],"error":str(e)[:160]})
# Exclude fields crossing chip boundaries rather than leak/duplicate them.
by=collections.defaultdict(list)
for r in rows:by[r["field"]].append(r)
rows=sorted([a[0] for a in by.values() if len(a)==1],key=lambda r:r["field"])
print("CHIPS",len(candidates),"FAILED",len(failed),"FIELDS",len(rows),flush=True)
assert len(rows)>=500,"Insufficient labelled fields"
X=np.asarray([r["features"] for r in rows]);B=np.asarray([r["baseline"] for r in rows]);y=np.asarray([r["label"] for r in rows]);groups=np.asarray([f"{int(np.floor(r['lon']/.5))}:{int(np.floor(r['lat']/.5))}" for r in rows])
assert len(set(groups))>=5 and np.isfinite(X).all()
models={"majority":(lambda:DummyClassifier(strategy="most_frequent"),B),"forest_baseline":(lambda:RandomForestClassifier(n_estimators=150,min_samples_leaf=3,class_weight="balanced",random_state=42,n_jobs=2),B),"forest_rich":(lambda:RandomForestClassifier(n_estimators=300,min_samples_leaf=2,class_weight="balanced_subsample",random_state=42,n_jobs=2),X),"extra_trees":(lambda:ExtraTreesClassifier(n_estimators=300,min_samples_leaf=2,class_weight="balanced",random_state=42,n_jobs=2),X),"hist_gradient":(lambda:HistGradientBoostingClassifier(max_iter=160,max_leaf_nodes=15,l2_regularization=2,class_weight="balanced",random_state=42),X)}
labels=sorted(set(y.tolist()));folds=[];preds={k:np.full(len(y),-1) for k in models};confidence={k:np.zeros(len(y)) for k in models}
for i,(tr,te) in enumerate(GroupKFold(n_splits=5).split(X,y,groups)):
    assert not set(groups[tr])&set(groups[te])
    assert not {rows[j]["field"] for j in tr}&{rows[j]["field"] for j in te}
    res={}
    for name,(make,features) in models.items():
        m=make();m.fit(features[tr],y[tr]);pred=m.predict(features[te]);prob=m.predict_proba(features[te]).max(axis=1)
        preds[name][te]=pred;confidence[name][te]=prob
        res[name]={"accuracy":float(accuracy_score(y[te],pred)),"macroF1":float(f1_score(y[te],pred,labels=labels,average="macro",zero_division=0)),"confusion":confusion_matrix(y[te],pred,labels=labels).tolist()}
    folds.append({"fold":i,"train":len(tr),"test":len(te),"heldBlocks":sorted(set(groups[te])),"unseenTestClasses":sorted(set(y[te])-set(y[tr])),"metrics":res})
    print("FOLD",i,json.dumps({k:v["macroF1"] for k,v in res.items()}),flush=True)
pooled={}
for k,p in preds.items():
    assert (p>=0).all()
    selective=[]
    for threshold in [.5,.7,.9]:
        a=confidence[k]>=threshold
        selective.append({"threshold":threshold,"retained":int(a.sum()),"coverage":float(a.mean()),"accuracy":float(accuracy_score(y[a],p[a])) if a.any() else None})
    pooled[k]={"accuracy":float(accuracy_score(y,p)),"macroF1":float(f1_score(y,p,labels=labels,average="macro",zero_division=0)),"perClass":classification_report(y,p,labels=labels,output_dict=True,zero_division=0),"selective":selective}
report={"source":base,"doi":"10.34911/rdnt.wu92p1","license":"CC-BY-4.0","scope":"Historical single-composite field benchmark. Same-fold feature ablation; not independent state or season validation. Fixed models; pooled scores exploratory. Confidence thresholds are uncalibrated diagnostics, not reliability guarantees.","chipsRequested":len(candidates),"failed":failed,"fields":len(rows),"blocks":len(set(groups)),"labels":labels,"classCounts":dict(collections.Counter(map(int,y))),"bands":bands,"richFeatureCount":int(X.shape[1]),"baselineFeatureCount":int(B.shape[1]),"folds":folds,"pooled":pooled,"meanMacroF1":{k:float(np.mean([f["metrics"][k]["macroF1"] for f in folds])) for k in models},"releaseGate":{"operational":False,"reason":"No independent Rajasthan 2026 labels, calibrated confidence or temporal transfer test"}}
(out/"crop-v2-report.json").write_text(json.dumps(report,indent=2)+"\n")
(out/"crop-v2-oof.json").write_text(json.dumps({"scope":"Historical public ground labels, no 2026 predictions","rows":[{"field":r["field"],"block":str(groups[i]),"actual":int(y[i]),"predictions":{k:{"class":int(p[i]),"confidence":float(confidence[k][i])} for k,p in preds.items()}} for i,r in enumerate(rows)]},separators=(",",":"))+"\n")
print("BENCHMARK_V2",json.dumps({"fields":report["fields"],"blocks":report["blocks"],"chips":report["chipsRequested"],"failed":len(failed),"richFeatures":report["richFeatureCount"],"meanMacroF1":report["meanMacroF1"],"pooled":{k:{"macroF1":v["macroF1"],"accuracy":v["accuracy"]} for k,v in pooled.items()},"releaseGate":report["releaseGate"]}),flush=True)
