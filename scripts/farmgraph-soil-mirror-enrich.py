"""Regional SoilGrids mirror enrichment. Published geodata units; no farm tests."""
import json,pathlib,math,statistics,collections
import rasterio
from rasterio.windows import from_bounds
ROOT=pathlib.Path(__file__).resolve().parents[1]
src=ROOT/"dashboard/src"
sat=json.loads((src/"farmgraph-worldcover2021.json").read_text())
ph=json.loads((src/"farmgraph-soil-ph30s.json").read_text())
points=sat["records"]; records={r["id"]:{"id":r["id"],"soil":{"phh2o":r["phh2o"]}} for r in ph["records"]}
spec={"soc":("g/kg",0,600),"nitrogen":("g/kg",0,50),"sand":("%",0,100),"clay":("%",0,100),"silt":("%",0,100)}
sources={};failed={};xs=[r["lon"] for r in points];ys=[r["lat"] for r in points]
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",GDAL_HTTP_TIMEOUT="25",GDAL_HTTP_MAX_RETRY="1",GDAL_HTTP_CONNECTTIMEOUT="15",VSI_CACHE="FALSE"):
    for k,(unit,lo,hi) in spec.items():
        url=f"https://geodata.ucdavis.edu/geodata/soil/soilgrids/{k}_0-5cm_mean_30s.tif"
        try:
            with rasterio.open(url) as ds:
                assert ds.crs.to_epsg()==4326 and all(abs(x-1/120)<1e-7 for x in ds.res)
                w=from_bounds(min(xs)-.02,min(ys)-.02,max(xs)+.02,max(ys)+.02,ds.transform).round_offsets().round_lengths()
                assert w.width*w.height<2_000_000
                a=ds.read(1,window=w,masked=True);aff=ds.window_transform(w);scale,offset=ds.scales[0],ds.offsets[0]
                vals={}
                for p,x,y in zip(points,xs,ys):
                    c,r=(~aff)*(x,y);r,c=math.floor(r),math.floor(c)
                    v=None if bool(a.mask[r,c]) else float(a[r,c])*scale+offset
                    if v is not None and not math.isfinite(v):v=None
                    if v is not None and not lo<=v<=hi:raise ValueError("Out of documented unit range")
                    vals[p["id"]]=v
                vs=[v for v in vals.values() if v is not None]
                assert len(vs)>=.7*len(points)
                sources[k]={"url":url,"unit":unit,"valid":len(vs),"min":min(vs),"max":max(vs),"scale":scale,"offset":offset,"resolutionDegrees":list(ds.res),"metadata":ds.tags(1)}
                for id,v in vals.items():records[id]["soil"][k]=v
                print(k,sources[k]["valid"],min(vs),max(vs),flush=True)
        except Exception as e:
            failed[k]=str(e)[:300];print(k,"FAILED",failed[k],flush=True)
# Texture fractions must approximately close; reject the entire texture trio if inconsistent.
texture=["sand","clay","silt"]
if all(k in sources for k in texture):
    totals=[sum(r["soil"][k] for k in texture) for r in records.values() if all(r["soil"].get(k) is not None for k in texture)]
    ok=sum(95<=v<=105 for v in totals)/max(1,len(totals))
    if ok<.95:
        for k in texture:
            sources.pop(k);failed[k]="Texture mass closure failed"
            for r in records.values():r["soil"].pop(k,None)
    print("texture closure",ok,flush=True)
assert sources,"No new valid soil layer"
groups=collections.defaultdict(list)
for p in points:
    if p.get("clusterId"):groups[p["clusterId"]].append(records[p["id"]]["soil"])
clusters=[]
for c in sat["clusters"]:
    summary={}
    for k in ["phh2o",*sources]:
        vals=[r[k] for r in groups[c["id"]] if r.get(k) is not None]
        summary[k]={"n":len(vals),"median":round(statistics.median(vals),3) if vals else None,"min":round(min(vals),3) if vals else None,"max":round(max(vals),3) if vals else None}
    clusters.append({"id":c["id"],"soil":summary})
result={"dataset":"UC Davis geodata aggregated SoilGrids 30 arcsecond surface mean models","depth":"0-5cm","license":"CC BY 4.0","documentation":"https://rspatial.github.io/geodata/reference/soil_grids.html","method":"Nearest raster cell; documented conventional units, no additional undocumented conversion. Spatial min/max not uncertainty. Total nitrogen not plant-available nitrogen. No fertilizer prescription.","sources":sources,"failed":failed,"records":list(records.values()),"clusters":clusters}
out=ROOT/"farmgraph-soil-enriched-evidence";out.mkdir(exist_ok=True)
(out/"soil30s.json").write_text(json.dumps(result,separators=(",",":"))+"\n")
print(json.dumps({"points":len(records),"clusters":len(clusters),"valid":{k:v["valid"] for k,v in sources.items()},"failed":failed}))
