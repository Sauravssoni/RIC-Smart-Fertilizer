"""Bounded Sentinel-2 pilot: 12 existing cropland reference points, two 2025 windows.
Use Earth Search C1 L2A only, 10 m red/NIR and 20 m SCL vegetation/bare-ground pixels.
No field delineation or crop label. Reject ambiguous radiometry instead of guessing."""
import json,pathlib,math,statistics,concurrent.futures as cf
import rasterio
from rasterio.warp import transform
from pystac_client import Client
ROOT=pathlib.Path(__file__).resolve().parents[1]
w=json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text())
names=["JAIPUR","KOTA","JODHPUR","GANGANAGAR","HANUMANGARH","ALWAR"]
points=[]
for name in names:
    r=[p for p in w["records"] if p["districtId"].endswith("-"+name) and p.get("clusterId")]
    if r:
        for i in sorted(set([len(r)//3,2*len(r)//3])):points.append(r[i])
assert len(points)==12
windows=[("2025-winter","2025-02-01/2025-02-28"),("2025-monsoon","2025-09-01/2025-09-30")]
catalog="https://earth-search.aws.element84.com/v1"
def sample(asset,lon,lat):
    with rasterio.open(asset.href) as ds:
        x,y=transform("EPSG:4326",ds.crs,[lon],[lat]);r,c=ds.index(x[0],y[0])
        if not(0<=r<ds.height and 0<=c<ds.width):raise ValueError("Outside raster")
        a=next(ds.sample([(x[0],y[0])],masked=True))[0]
        if bool(getattr(a,"mask",False)):raise ValueError("Nodata")
        return float(a),list(ds.res)
def reflectance(item,k,lon,lat):
    a=item.assets[k];bands=a.extra_fields.get("raster:bands",[])
    if not bands:raise ValueError("Missing radiometric metadata")
    b=bands[0];scale=b.get("scale");offset=b.get("offset",0)
    if scale!=.0001 or offset not in (0,-.1):raise ValueError("Unsupported radiometry")
    # C1 uses a consistent processing baseline. Reject contradictory explicit flags.
    applied=item.properties.get("earthsearch:boa_offset_applied")
    if applied is True and offset!=0:raise ValueError("Conflicting offset metadata")
    raw,res=sample(a,lon,lat)
    if raw<=0 or any(abs(v-10)>0.01 for v in res):raise ValueError("Invalid 10m band sample")
    value=raw*scale+offset
    if not 0<=value<=1.5:raise ValueError("Reflectance outside supported range")
    return value,{"url":a.href.split("?")[0],"scale":scale,"offset":offset,"raw":raw,"resolutionMeters":res}
def acquire(p,label,window):
    errors=[]
    try:
        c=Client.open(catalog)
        items=list(c.search(collections=["sentinel-2-c1-l2a"],intersects={"type":"Point","coordinates":[p["lon"],p["lat"]]},datetime=window,max_items=20).items())
        candidates=sorted(items,key=lambda i:(i.properties.get("eo:cloud_cover",100),i.id))[:4]
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",GDAL_HTTP_TIMEOUT="20",GDAL_HTTP_CONNECTTIMEOUT="12",GDAL_HTTP_MAX_RETRY="1",VSI_CACHE="FALSE"):
            for item in candidates:
                try:
                    if not all(k in item.assets for k in ["red","nir","scl"]):raise ValueError("Missing COG asset")
                    flag,res=sample(item.assets["scl"],p["lon"],p["lat"])
                    if flag not in (4,5):raise ValueError("SCL not vegetation/bare ground")
                    r,rm=reflectance(item,"red",p["lon"],p["lat"]);n,nm=reflectance(item,"nir",p["lon"],p["lat"])
                    if r+n<=0:raise ValueError("Zero reflectance denominator")
                    ndvi=(n-r)/(n+r)
                    return {"id":p["id"],"districtId":p["districtId"],"lon":p["lon"],"lat":p["lat"],"window":label,"ndvi":round(ndvi,6),"item":item.id,"datetime":item.properties.get("datetime"),"scl":int(flag),"sclAsset":item.assets["scl"].href.split("?")[0],"sclResolutionMeters":res,"red":rm,"nir":nm}
                except Exception as e:errors.append(str(e).split("?")[0][:150])
    except Exception as e:errors.append(str(e).split("?")[0][:150])
    return {"id":p["id"],"districtId":p["districtId"],"lon":p["lon"],"lat":p["lat"],"window":label,"ndvi":None,"errors":errors or ["No catalog items"]}
rows=[]
with cf.ThreadPoolExecutor(max_workers=3) as pool:
    fs=[pool.submit(acquire,p,label,window) for p in points for label,window in windows]
    for f in cf.as_completed(fs):
        r=f.result();rows.append(r);print(r["id"],r["window"],r["ndvi"],flush=True)
rows.sort(key=lambda r:(r["id"],r["window"]))
valid=sum(r["ndvi"] is not None for r in rows)
out=ROOT/"farmgraph-sentinel-pilot-evidence";out.mkdir(exist_ok=True)
(out/"sentinel-pilot.json").write_text(json.dumps({"dataset":"Copernicus Sentinel-2 Collection 1 L2A, Earth Search","catalog":catalog,"method":"Nonrandom 12-point pilot selected from six historical district cropland planning groups, nearest 10m red/NIR pixel, SCL 4/5 only, first valid candidate among four lowest scene cloud cover. Different dates, not comparable phenology without controls. No crop type, parcel or area claims.","windows":dict(windows),"records":rows,"valid":valid},separators=(",",":"))+"\n")
assert valid>0,"No verified Sentinel-2 samples"
print("VALID",valid,"OF",len(rows))
