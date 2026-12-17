"""Sentinel-2 cropland reference expansion: deterministic shards, two 2026 windows.
Use Earth Search C1 L2A only, 10 m red/NIR and 20 m SCL vegetation/bare-ground pixels.
No field delineation or crop label. Reject ambiguous radiometry instead of guessing."""
import json,pathlib,math,statistics,concurrent.futures as cf
import rasterio
from rasterio.warp import transform
from pystac_client import Client
ROOT=pathlib.Path(__file__).resolve().parents[1]
w=json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text())
# Disjoint deterministic shards. All existing cropland-dominant reference locations.
import os
allpoints=sorted([p for p in w["records"] if p.get("clusterId")],key=lambda p:p["id"])
assert len(allpoints)==1933
shard=int(os.environ.get("SHARD","0"));shards=12
assert 0<=shard<shards
points=allpoints[shard::shards]
windows=[("2026-winter","2026-02-01/2026-02-28"),("2026-monsoon","2026-09-01/2026-09-30")]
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
out=ROOT/"farmgraph-sentinel-cropland-evidence";out.mkdir(exist_ok=True)
(out/f"sentinel-shard-{shard}.json").write_text(json.dumps({"dataset":"Copernicus Sentinel-2 Collection 1 L2A, Earth Search","catalog":catalog,"method":"All cropland-dominant historical reference locations partitioned into 12 disjoint shards. Nearest 10m red/NIR, blue/green and 20m red-edge/SWIR where valid; SCL 4/5 only. Mixed native resolutions, not resampled. No crop labels or field boundaries.","shard":shard,"shards":shards,"windows":dict(windows),"records":rows,"valid":valid},separators=(",",":"))+"\n")
assert len(rows)==2*len(points),"Incomplete shard"
print("VALID",valid,"OF",len(rows))
