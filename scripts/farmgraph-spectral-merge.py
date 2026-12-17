"""Merge all 12 complete immutable shard artifacts, never silently drop rows.
Call with artifact directory as argv[1]. Does not publish or infer crop labels."""
import json,pathlib,sys,hashlib,math
ROOT=pathlib.Path(__file__).resolve().parents[1]
p=pathlib.Path(sys.argv[1]);files=sorted(p.rglob("sentinel-shard-*.json"))
assert len(files)==12,"All 12 shard artifacts required"
world=json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text())
points=sorted([r for r in world["records"] if r.get("clusterId")],key=lambda r:r["id"])
assert len(points)==1933
by={r["id"]:r for r in points};seen=set();rows=[];sources={};windows={"2026-winter":"2026-02-01/2026-02-28","2026-monsoon":"2026-09-01/2026-09-30"}
def reflect(a,res):
    assert a["scale"]==.0001 and a["offset"] in (0,-.1) and a["raw"]>0
    assert len(a["resolutionMeters"])==2 and all(abs(x-res)<.01 for x in a["resolutionMeters"])
    assert a["url"].startswith("https://") and "?" not in a["url"]
    v=a["raw"]*a["scale"]+a["offset"];assert 0<=v<=1.5
    return v
def ratio(a,b):return None if b is None or a+b<=0 else (a-b)/(a+b)
def equal(a,b):return (a is None and b is None) or (isinstance(a,(float,int)) and b is not None and math.isfinite(a) and abs(a-b)<1e-6)
for f in files:
    raw=f.read_bytes();d=json.loads(raw);i=d["shard"];assert i not in seen and 0<=i<12 and d["shards"]==12 and d["windows"]==windows;seen.add(i)
    expected={(r["id"],k) for r in points[i::12] for k in windows};actual={(r["id"],r["window"]) for r in d["records"]};assert actual==expected and len(actual)==len(d["records"])
    assert d["valid"]==sum(r["ndvi"] is not None for r in d["records"])
    sources[str(i)]=hashlib.sha256(raw).hexdigest()
    for r in d["records"]:
        q=by[r["id"]];assert all(r[k]==q[k] for k in ["clusterId","districtId","lon","lat"])
        if r["ndvi"] is None:
            assert r["errors"];rows.append(r);continue
        start,end=windows[r["window"]].split("/");assert start<=r["datetime"][:10]<=end and r["scl"] in (4,5) and r["item"]
        assert len(r["sclResolutionMeters"])==2 and all(abs(x-20)<.01 for x in r["sclResolutionMeters"])
        assert r["sclAsset"].startswith("https://") and "?" not in r["sclAsset"]
        red,nir=reflect(r["red"],10),reflect(r["nir"],10)
        assert equal(r["ndvi"],ratio(nir,red))
        extras=r["extras"];assert set(extras)=={"blue","green","rededge1","swir16"}
        v={}
        for k,res in [("blue",10),("green",10),("rededge1",20),("swir16",20)]:
            a=extras[k];v[k]=None if a is None else reflect(a,res)
            if a is not None:assert equal(a["reflectance"],v[k])
        assert set(r["features"])=={"gndvi","ndre","ndmi"}
        for k,b in [("gndvi","green"),("ndre","rededge1"),("ndmi","swir16")]:assert equal(r["features"][k],ratio(nir,v[b]))
        rows.append(r)
assert seen==set(range(12)) and len(rows)==3866
rows.sort(key=lambda r:(r["id"],r["window"]))
summary={}
for k in windows:
    a=[r for r in rows if r["window"]==k];n=sum(r["ndvi"] is not None for r in a)
    assert len(a)==1933 and n>=.7*len(a),"Insufficient per-period coverage"
    summary[k]={"requested":len(a),"ndvi":n,"missing":len(a)-n,**{feature:sum(r.get("features",{}).get(feature) is not None for r in a) for feature in ["gndvi","ndre","ndmi"]}}
out=ROOT/"farmgraph-cropland-merged-evidence";out.mkdir(exist_ok=True)
(out/"sentinel-cropland.json").write_text(json.dumps({"dataset":"Sentinel-2 C1 L2A Earth Search","scope":"Historical cropland-dominant reference samples, not farm polygons or crop labels","windows":windows,"shardHashes":sources,"coverage":summary,"records":rows},separators=(",",":"))+"\n")
print("PASS merged 3866 explicit slots",json.dumps(summary))
