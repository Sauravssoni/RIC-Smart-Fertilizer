"""Bounded AgriFieldNet ground-label benchmark, no deployment or 2026 crop inference.
Downloads public training chips only, groups fields by geographic blocks, compares
majority, logistic and random forest baselines. Keep source URLs and label IDs."""
import json,os,pathlib,hashlib,urllib.request,concurrent.futures as cf,collections
import numpy as np
import rasterio
from rasterio.warp import transform
from sklearn.model_selection import GroupKFold,StratifiedGroupKFold
from sklearn.metrics import accuracy_score,f1_score,confusion_matrix,classification_report
from sklearn.ensemble import RandomForestClassifier,ExtraTreesClassifier,HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.dummy import DummyClassifier
import boto3
from botocore import UNSIGNED
from botocore.config import Config
ROOT=pathlib.Path(__file__).resolve().parents[1];out=ROOT/"farmgraph-crop-v3-evidence";out.mkdir(exist_ok=True)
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
# No coordinates or geographic labels as predictors. Persist reproducible feature matrix.
X=np.asarray([r["features"] for r in rows]);B=np.asarray([r["baseline"] for r in rows]);y=np.asarray([r["label"] for r in rows]);groups=np.asarray([f"{int(np.floor(r['lon']/.5))}:{int(np.floor(r['lat']/.5))}" for r in rows])
assert len(set(groups))>=5 and np.isfinite(X).all()
np.savez_compressed(out/"crop-v3-features.npz",X=X,B=B,y=y,groups=groups,field_ids=np.asarray([r["field"] for r in rows]))
labels=sorted(set(y.tolist()))
from sklearn.utils.class_weight import compute_sample_weight
from sklearn.metrics import balanced_accuracy_score
# Fixed candidate recipes. Selection only inside each outer training partition.
recipes={"forest_base":("B",lambda:RandomForestClassifier(n_estimators=180,min_samples_leaf=3,class_weight="balanced",random_state=42,n_jobs=2)),"forest_rich":("X",lambda:RandomForestClassifier(n_estimators=180,min_samples_leaf=2,class_weight="balanced_subsample",random_state=42,n_jobs=2)),"extra_rich":("X",lambda:ExtraTreesClassifier(n_estimators=180,min_samples_leaf=3,class_weight="balanced",random_state=42,n_jobs=2)),"hist_rich":("X",lambda:HistGradientBoostingClassifier(max_iter=100,max_leaf_nodes=15,l2_regularization=3,class_weight="balanced",random_state=42)),"logistic_balanced":("X",lambda:make_pipeline(StandardScaler(),LogisticRegression(max_iter=1500,C=.5,class_weight="balanced",random_state=42)))}
matrix={"X":X,"B":B};outer=GroupKFold(n_splits=5);folds=[];pred=np.full(len(y),-1);confidence=np.zeros(len(y));accepted=np.zeros(len(y),dtype=bool)
for i,(tr,te) in enumerate(outer.split(X,y,groups)):
    assert not set(groups[tr])&set(groups[te])
    inner=list(GroupKFold(n_splits=3).split(X[tr],y[tr],groups[tr]))
    scores={};oof={}
    for name,(kind,make) in recipes.items():
        A=matrix[kind];pp=np.full(len(tr),-1);pc=np.zeros(len(tr))
        for a,b in inner:
            assert not set(groups[tr[a]])&set(groups[tr[b]])
            m=make();m.fit(A[tr[a]],y[tr[a]]);pp[b]=m.predict(A[tr[b]]);pc[b]=m.predict_proba(A[tr[b]]).max(axis=1)
        assert (pp>=0).all()
        scores[name]=float(f1_score(y[tr],pp,labels=labels,average="macro",zero_division=0));oof[name]=(pp,pc)
    chosen=max(scores,key=scores.get);pp,pc=oof[chosen]
    # Abstention threshold selected ONLY on inner out-of-fold predictions.
    eligible=[]
    for t in [.5,.6,.7,.8,.9,.95]:
        keep=pc>=t
        if keep.sum()>=30 and keep.mean()>=.1 and accuracy_score(y[tr][keep],pp[keep])>=.8:eligible.append(t)
    threshold=min(eligible) if eligible else None
    kind,make=recipes[chosen];A=matrix[kind];m=make();m.fit(A[tr],y[tr]);pred[te]=m.predict(A[te]);confidence[te]=m.predict_proba(A[te]).max(axis=1)
    if threshold is not None:accepted[te]=confidence[te]>=threshold
    folds.append({"fold":i,"chosen":chosen,"innerMacroF1":scores,"threshold":threshold,"testN":len(te),"testAccuracy":float(accuracy_score(y[te],pred[te])),"testMacroF1":float(f1_score(y[te],pred[te],labels=labels,average="macro",zero_division=0)),"accepted":int(accepted[te].sum()),"heldBlocks":sorted(set(groups[te])),"unseenTestClasses":sorted(set(y[te])-set(y[tr]))})
    print("NESTED_FOLD",i,chosen,folds[-1]["testMacroF1"],"threshold",threshold,flush=True)
assert (pred>=0).all()
# Group bootstrap (descriptive uncertainty for these held-out predictions; not prospective).
rng=np.random.default_rng(42);unique=np.unique(groups);indices={g:np.where(groups==g)[0] for g in unique};boot=[]
for _ in range(300):
    sample=np.concatenate([indices[g] for g in rng.choice(unique,len(unique),replace=True)])
    boot.append(f1_score(y[sample],pred[sample],labels=labels,average="macro",zero_division=0))
report={"source":base,"doi":"10.34911/rdnt.wu92p1","scope":"Historical single-composite labels only; nested geographic validation and abstention. No temporal transfer claim.","fields":len(rows),"blocks":len(unique),"chips":len(candidates),"failed":failed,"features":int(X.shape[1]),"folds":folds,"pooled":{"accuracy":float(accuracy_score(y,pred)),"macroF1":float(f1_score(y,pred,labels=labels,average="macro",zero_division=0)),"blockBootstrapF1Interval":np.percentile(boot,[2.5,97.5]).tolist(),"accepted":int(accepted.sum()),"acceptedCoverage":float(accepted.mean()),"acceptedAccuracy":float(accuracy_score(y[accepted],pred[accepted])) if accepted.any() else None,"perClass":classification_report(y,pred,labels=labels,output_dict=True,zero_division=0)},"releaseGate":{"operational":False,"reason":"No independent local temporal labels or crop-season transfer evidence; confidence is not calibrated."}}
(out/"crop-v3-report.json").write_text(json.dumps(report,indent=2)+"\n")
print("NESTED_RESULT",json.dumps({k:report[k] for k in ["fields","blocks","chips","releaseGate"]}|{k:v for k,v in report["pooled"].items() if k!="perClass"}),flush=True)
