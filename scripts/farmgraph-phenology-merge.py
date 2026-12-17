"""Validate exact matched 145-point phenology acquisition; preserve missing values.
Eight new months and two earlier independently validated windows. Not continuous
phenology, crop identification, or a controlled temporal comparison."""
import json,pathlib,sys,math,hashlib,collections
ROOT=pathlib.Path(__file__).resolve().parents[1];src=ROOT/"dashboard/src"
prior=json.loads((src/"farmgraph-sentinel-groups.json").read_text())
ids=sorted(set(r["id"] for r in prior["records"]));assert len(ids)==145
world={r["id"]:r for r in json.loads((src/"farmgraph-worldcover2021.json").read_text())["records"]}
windows={"2026-"+m:"2026-"+m+"-01/2026-"+m+"-"+e for m,e in [("01","31"),("03","31"),("04","30"),("06","30"),("07","31"),("08","31"),("10","31"),("11","30")]}
files=sorted(pathlib.Path(sys.argv[1]).rglob("phenology-shard-*.json"));assert len(files)==4
def refl(a,res):
    assert a["scale"]==.0001 and a["offset"] in (0,-.1) and a["raw"]>0
    assert len(a["resolutionMeters"])==2 and all(abs(x-res)<.01 for x in a["resolutionMeters"])
    assert a["url"].startswith("https://") and "?" not in a["url"]
    v=a["raw"]*a["scale"]+a["offset"];assert 0<=v<=1.5
    return v
def ratio(a,b):return None if b is None or a+b<=0 else (a-b)/(a+b)
def eq(a,b):return a is None and b is None or isinstance(a,(int,float)) and b is not None and math.isfinite(a) and abs(a-b)<1e-6
rows=[];seen=set();hashes={}
for f in files:
    raw=f.read_bytes();d=json.loads(raw);i=d["shard"];assert i not in seen and 0<=i<4 and d["shards"]==4 and d["windows"]==windows;seen.add(i);hashes[str(i)]=hashlib.sha256(raw).hexdigest()
    expected={(id,m) for id in ids[i::4] for m in windows};actual={(r["id"],r["window"]) for r in d["records"]};assert actual==expected and len(actual)==len(d["records"])
    assert d["valid"]==sum(r["ndvi"] is not None for r in d["records"])
    for r in d["records"]:
        p=world[r["id"]];assert all(r[k]==p[k] for k in ["districtId","clusterId","lon","lat"])
        if r["ndvi"] is None:
            assert r["errors"];rows.append(r);continue
        a,b=windows[r["window"]].split("/");assert a<=r["datetime"][:10]<=b and r["scl"] in (4,5) and r["item"]
        assert len(r["sclResolutionMeters"])==2 and all(abs(x-20)<.01 for x in r["sclResolutionMeters"])
        assert r["sclAsset"].startswith("https://") and "?" not in r["sclAsset"]
        red,nir=refl(r["red"],10),refl(r["nir"],10);assert eq(r["ndvi"],ratio(nir,red))
        assert set(r["extras"])=={"blue","green","rededge1","swir16"};v={}
        for k,res in [("blue",10),("green",10),("rededge1",20),("swir16",20)]:
            x=r["extras"][k];v[k]=None if x is None else refl(x,res)
            if x is not None:assert eq(x["reflectance"],v[k])
        for k,b in [("gndvi","green"),("ndre","rededge1"),("ndmi","swir16")]:assert eq(r["features"][k],ratio(nir,v[b]))
        rows.append(r)
assert len(rows)==1160 and seen==set(range(4))
coverage={}
for m in windows:
    rs=[r for r in rows if r["window"]==m];n=sum(r["ndvi"] is not None for r in rs);assert len(rs)==145
    coverage[m]={"requested":145,"ndvi":n,"missing":145-n,**{k:sum(r.get("features",{}).get(k) is not None for r in rs) for k in ["gndvi","ndre","ndmi"]}}
# A poor month is not removed or imputed; explicitly identify it.
assert sum(x["ndvi"] for x in coverage.values())>=.7*1160,"Overall acquisition coverage too low"
out=ROOT/"farmgraph-phenology-merged-evidence";out.mkdir(exist_ok=True)
rows.sort(key=lambda r:(r["id"],r["window"]))
(out/"phenology-raw.json").write_text(json.dumps({"dataset":"Sentinel-2 C1 L2A Earth Search","scope":"Nonrandom 145 matched reference locations, single selected scene per month; not crop phenology ground truth.","windows":windows,"shardHashes":hashes,"coverage":coverage,"records":rows},separators=(",",":"))+"\n")
print("PASS_PHENOLOGY",json.dumps(coverage))
