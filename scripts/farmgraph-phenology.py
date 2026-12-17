"""Sentinel-2 monthly phenology research at matched planning-group reference points.
Use Earth Search C1 L2A only, 10 m red/NIR and 20 m SCL vegetation/bare-ground pixels.
No field delineation or crop label. Reject ambiguous radiometry instead of guessing."""
import json,pathlib,math,statistics,concurrent.futures as cf
import rasterio
from rasterio.warp import transform
from pystac_client import Client
ROOT=pathlib.Path(__file__).resolve().parents[1]
w=json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text())
# Match the same 145 reference points used in the validated February/September study.
import os
study=json.loads((ROOT/"dashboard/src/farmgraph-sentinel-groups.json").read_text())
ids=sorted(set(r["id"] for r in study["records"]))
assert len(ids)==145
pointmap={p["id"]:p for p in w["records"]}
allpoints=[pointmap[id] for id in ids]
shard=int(os.environ.get("SHARD","0"));shards=4
assert 0<=shard<shards
points=allpoints[shard::shards]
windows=[("2026-"+m,"2026-"+m+"-01/2026-"+m+"-"+end) for m,end in [("01","31"),("03","31"),("04","30"),("06","30"),("07","31"),("08","31"),("10","31"),("11","30")]]
catalog="https://earth-search.aws.element84.com/v1"
def sample(asset,lon,lat):
    with rasterio.open(asset.href) as ds:
        x,y=transform("EPSG:4326",ds.crs,[lon],[lat]);r,c=ds.index(x[0],y[0])
        if not(0<=r<ds.height and 0<=c<ds.width):raise ValueError("Outside raster")
        a=next(ds.sample([(x[0],y[0])],masked=True))[0]
        if bool(getattr(a,"mask",False)):raise ValueError("Nodata")
        return float(a),list(ds.res)
def reflectance(item,k,lon,lat,resolution=10):
    a=item.assets[k];bands=a.extra_fields.get("raster:bands",[])
    if not bands:raise ValueError("Missing radiometric metadata")
    b=bands[0];scale=b.get("scale");offset=b.get("offset",0)
    if scale!=.0001 or offset not in (0,-.1):raise ValueError("Unsupported radiometry")
    # C1 uses a consistent processing baseline. Reject contradictory explicit flags.
    applied=item.properties.get("earthsearch:boa_offset_applied")
    if applied is True and offset!=0:raise ValueError("Conflicting offset metadata")
    raw,res=sample(a,lon,lat)
    if raw<=0 or any(abs(v-resolution)>0.01 for v in res):raise ValueError("Invalid band sample")
    value=raw*scale+offset
    if not 0<=value<=1.5:raise ValueError("Reflectance outside supported range")
    return value,{"url":a.href.split("?")[0],"scale":scale,"offset":offset,"raw":raw,"resolutionMeters":res}
def acquire(p,label,window):
    errors=[]
    try:
        c=Client.open(catalog)
        items=list(c.search(collections=["sentinel-2-c1-l2a"],intersects={"type":"Point","coordinates":[p["lon"],p["lat"]]},datetime=window,max_items=30).items())
        candidates=sorted(items,key=lambda i:(i.properties.get("eo:cloud_cover",100),i.id))[:6]
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",GDAL_HTTP_TIMEOUT="20",GDAL_HTTP_CONNECTTIMEOUT="12",GDAL_HTTP_MAX_RETRY="1",VSI_CACHE="FALSE"):
            for item in candidates:
                try:
                    if not all(k in item.assets for k in ["red","nir","scl"]):raise ValueError("Missing COG asset")
                    flag,res=sample(item.assets["scl"],p["lon"],p["lat"])
                    if flag not in (4,5):raise ValueError("SCL not vegetation/bare ground")
                    r,rm=reflectance(item,"red",p["lon"],p["lat"]);n,nm=reflectance(item,"nir",p["lon"],p["lat"])
                    if r+n<=0:raise ValueError("Zero reflectance denominator")
                    ndvi=(n-r)/(n+r)
                    # Additional features must come from the same scene; no cross-date fusion.
                    extras={}
                    for key,resolution in [("blue",10),("green",10),("rededge1",20),("swir16",20)]:
                        try:
                            v,m=reflectance(item,key,p["lon"],p["lat"],resolution)
                            extras[key]={"reflectance":v,**m}
                        except Exception:
                            extras[key]=None
                    def ratio(a,b):return round((a-b)/(a+b),6) if a is not None and b is not None and a+b>0 else None
                    def val(k):return extras[k]["reflectance"] if extras[k] else None
                    features={"gndvi":ratio(n,val("green")),"ndre":ratio(n,val("rededge1")),"ndmi":ratio(n,val("swir16"))}
                    return {"id":p["id"],"districtId":p["districtId"],"lon":p["lon"],"lat":p["lat"],"clusterId":p["clusterId"],"extras":extras,"features":features,"window":label,"ndvi":round(ndvi,6),"item":item.id,"datetime":item.properties.get("datetime"),"scl":int(flag),"sclAsset":item.assets["scl"].href.split("?")[0],"sclResolutionMeters":res,"red":rm,"nir":nm}
                except Exception as e:errors.append(str(e).split("?")[0][:150])
    except Exception as e:errors.append(str(e).split("?")[0][:150])
    return {"id":p["id"],"districtId":p["districtId"],"lon":p["lon"],"lat":p["lat"],"clusterId":p["clusterId"],"window":label,"ndvi":None,"errors":errors or ["No catalog items"]}
rows=[]
with cf.ThreadPoolExecutor(max_workers=3) as pool:
    fs=[pool.submit(acquire,p,label,window) for p in points for label,window in windows]
    for f in cf.as_completed(fs):
        r=f.result();rows.append(r);print(r["id"],r["window"],r["ndvi"],flush=True)
rows.sort(key=lambda r:(r["id"],r["window"]))
valid=sum(r["ndvi"] is not None for r in rows)
out=ROOT/"farmgraph-phenology-evidence";out.mkdir(exist_ok=True)
(out/f"phenology-shard-{shard}.json").write_text(json.dumps({"dataset":"Copernicus Sentinel-2 Collection 1 L2A, Earth Search","catalog":catalog,"method":"Same 145 nonrandom planning-group reference points; eight additional 2026 monthly windows partitioned into four disjoint shards. Nearest 10m red/NIR, blue/green and 20m red-edge/SWIR where valid; SCL 4/5 only. Mixed native resolutions, not resampled. No crop labels or field boundaries.","shard":shard,"shards":shards,"windows":dict(windows),"records":rows,"valid":valid},separators=(",",":"))+"\n")
assert len(rows)==len(windows)*len(points),"Incomplete shard"
print("VALID",valid,"OF",len(rows))
