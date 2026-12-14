"""CHIRPS v3 monthly rainfall point evidence, not farm measurements.
Historical 2024/2025 monsoon and winter months. No forecast or yield claim.
Uses final official COG with a bounded TIFF fallback. Keeps missing cells explicit."""
import concurrent.futures as cf, json, pathlib, tempfile, urllib.request, hashlib, math, statistics
import rasterio
from rasterio.windows import from_bounds
ROOT=pathlib.Path(__file__).resolve().parents[1]
points=json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text())["records"]
xs=[p["lon"] for p in points];ys=[p["lat"] for p in points]
base="https://data.chc.ucsb.edu/products/CHIRPS/v3.0/monthly/global"
periods=[f"{y}-{m:02d}" for y in (2024,2025) for m in (1,2,6,7,8,9)]
def acquire(period):
    y,m=period.split("-");name=f"chirps-v3.0.{y}.{m}.tif"
    def sample(ds,url,transport):
        if ds.crs.to_epsg()!=4326 or any(abs(x-.05)>1e-5 for x in ds.res):raise ValueError("Unexpected raster grid")
        w=from_bounds(min(xs)-.08,min(ys)-.08,max(xs)+.08,max(ys)+.08,ds.transform).round_offsets().round_lengths()
        a=ds.read(1,window=w,masked=True);aff=ds.window_transform(w);values=[]
        for x,y in zip(xs,ys):
            col,row=(~aff)*(x,y);row,col=math.floor(row),math.floor(col)
            v=a[row,col];n=None if bool(a.mask[row,col]) else float(v)*ds.scales[0]+ds.offsets[0]
            if n is not None and (not math.isfinite(n) or n<0 or n>3000):n=None
            values.append(None if n is None else round(n,3))
        valid=sum(v is not None for v in values)
        if valid<len(points)*.95:raise ValueError("Coverage below 95%")
        return {"period":period,"source":url,"transport":transport,"valid":valid,"values":values,"windowSha256":hashlib.sha256(a.filled(-9999).tobytes()).hexdigest(),"resolutionDegrees":list(ds.res)}
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",GDAL_HTTP_TIMEOUT="25",GDAL_HTTP_CONNECTTIMEOUT="15",GDAL_HTTP_MAX_RETRY="1"):
        url=f"{base}/cogs/{name}"
        try:
            with rasterio.open(url) as ds:return sample(ds,url,"COG regional window")
        except Exception as ex:print(period,"COG unavailable",str(ex)[:160],flush=True)
        url=f"{base}/tifs/{name}"
        with tempfile.TemporaryDirectory() as tmp:
            dest=pathlib.Path(tmp)/name
            with urllib.request.urlopen(url,timeout=45) as response,dest.open("wb") as f:
                size=0
                while True:
                    b=response.read(1024*1024)
                    if not b:break
                    size+=len(b)
                    if size>80_000_000:raise ValueError("Download limit")
                    f.write(b)
            with rasterio.open(dest) as ds:return sample(ds,url,"bounded final TIFF")
results=[];errors={}
with cf.ThreadPoolExecutor(max_workers=3) as pool:
    futures={pool.submit(acquire,p):p for p in periods}
    for f in cf.as_completed(futures):
        p=futures[f]
        try:r=f.result();results.append(r);print(p,r["valid"],flush=True)
        except Exception as e:errors[p]=str(e)[:300];print(p,"FAILED",errors[p],flush=True)
if not results:raise RuntimeError("No validated rainfall periods")
results.sort(key=lambda x:x["period"]);by={r["period"]:r for r in results};groups=[]
for c in json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text())["clusters"]:
    idx=[i for i,p in enumerate(points) if p.get("clusterId")==c["id"]]
    summary={}
    for year in (2024,2025):
        for season,months in [("winter_jan_feb",(1,2)),("monsoon_jun_sep",(6,7,8,9))]:
            ps=[f"{year}-{m:02d}" for m in months]
            vals=[sum(by[p]["values"][i] for p in ps) for i in idx if all(p in by and by[p]["values"][i] is not None for p in ps)]
            summary[f"{year}_{season}"]={"n":len(vals),"medianMm":round(statistics.median(vals),3) if vals else None}
    groups.append({"id":c["id"],"rainfall":summary})
out=ROOT/"farmgraph-climate-evidence";out.mkdir(exist_ok=True)
(out/"chirps3.json").write_text(json.dumps({"dataset":"CHIRPS v3 final monthly rainfall","unit":"mm/month","method":"Nearest 0.05-degree cell at historical reference point; group season median of complete point totals, not areal mean. Winter Jan–Feb is a partial winter window. No forecast.","sourceDocs":"https://www.chc.ucsb.edu/data/chirps3","pointIds":[p["id"] for p in points],"periods":results,"failed":errors,"clusters":groups},separators=(",",":"))+"\n")
print(json.dumps({"periods":len(results),"failed":errors,"points":len(points)}))
