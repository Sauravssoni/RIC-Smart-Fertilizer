"""Public MODIS Terra vegetation observations on historical reference points.
Four fixed historical 16-day composites, native 250m NDVI with reliability rank 0.
No farm delineation, yield, crop identification or current condition inference."""
import json,pathlib,math,statistics,datetime,concurrent.futures as cf
import numpy as np
import rasterio
from rasterio.warp import transform
from rasterio.windows import Window
from pystac_client import Client
import planetary_computer as pc
ROOT=pathlib.Path(__file__).resolve().parents[1]
sat=json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text());points=sat["records"]
bbox=[min(p["lon"] for p in points),min(p["lat"] for p in points),max(p["lon"] for p in points),max(p["lat"] for p in points)]
catalog=Client.open("https://planetarycomputer.microsoft.com/api/stac/v1")
periods=[(y,d) for y in (2023,2024,2025) for d in (33,241)]
NDVI="250m_16_days_NDVI";QA="250m_16_days_pixel_reliability"
def tile(item):
    raw=item.assets[NDVI]; qraw=item.assets[QA]; signed=pc.sign(item)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",GDAL_HTTP_TIMEOUT="25",GDAL_HTTP_CONNECTTIMEOUT="15",GDAL_HTTP_MAX_RETRY="1",VSI_CACHE="FALSE"):
        with rasterio.open(signed.assets[NDVI].href) as nd,rasterio.open(signed.assets[QA].href) as qa:
            if nd.crs!=qa.crs or nd.transform!=qa.transform or nd.shape!=qa.shape:raise ValueError("Unaligned quality raster")
            xs,ys=transform("EPSG:4326",nd.crs,[p["lon"] for p in points],[p["lat"] for p in points])
            indexes=[]
            for i,(x,y) in enumerate(zip(xs,ys)):
                r,c=nd.index(x,y)
                if 0<=r<nd.height and 0<=c<nd.width:indexes.append((i,r,c))
            if not indexes:return {},None
            r0=min(r for i,r,c in indexes);c0=min(c for i,r,c in indexes);r1=max(r for i,r,c in indexes)+1;c1=max(c for i,r,c in indexes)+1
            if (r1-r0)*(c1-c0)>24_000_000:raise ValueError("Tile window too large")
            window=Window(c0,r0,c1-c0,r1-r0);n=nd.read(1,window=window);q=qa.read(1,window=window)
            values={}
            for i,r,c in indexes:
                v=int(n[r-r0,c-c0]);flag=int(q[r-r0,c-c0])
                if flag==0 and -2000<=v<=10000 and (nd.nodata is None or v!=nd.nodata):values[i]=round(v*.0001,4)
            return values,{"item":item.id,"datetime":str(item.properties.get("start_datetime") or item.properties.get("datetime")),"ndviAsset":raw.href.split("?")[0],"qaAsset":qraw.href.split("?")[0],"valid":len(values),"resolutionMeters":list(nd.res)}
results=[];failed={}
for year,doy in periods:
    date=datetime.date(year,1,1)+datetime.timedelta(days=doy-1);end=date+datetime.timedelta(days=15);label=date.isoformat()
    try:
        found=list(catalog.search(collections=["modis-13Q1-061"],bbox=bbox,datetime=f"{date.isoformat()}T00:00:00Z/{end.isoformat()}T00:00:00Z",query={"platform":{"eq":"terra"}},max_items=40).items())
        print(label,"catalog items",len(found),[(x.id,x.properties.get("start_datetime"),x.properties.get("datetime"),x.properties.get("platform")) for x in found[:3]],flush=True)
        found=[x for x in found if x.properties.get("platform")=="terra" and (str(x.properties.get("start_datetime") or x.properties.get("datetime") or "").startswith(label) or f"A{year}{doy:03d}" in x.id)]
        if not found or len(found)>12:raise ValueError("Unexpected Terra tile count")
        values=[None]*len(points);sources=[];conflicts=0
        for item in sorted(found,key=lambda x:x.id):
            samples,source=tile(item)
            if source:sources.append(source)
            for i,v in samples.items():
                if values[i] is not None and abs(values[i]-v)>1e-4:conflicts+=1
                else:values[i]=v
        if conflicts:raise ValueError("Conflicting tile samples")
        valid=sum(v is not None for v in values)
        if valid<len(points)*.40:raise ValueError("Too few good-quality samples")
        results.append({"period":label,"valid":valid,"values":values,"sources":sources});print(label,valid,len(sources),flush=True)
    except Exception as e:failed[label]=str(e).split("?")[0][:250];print(label,"FAILED",failed[label],flush=True)
if not results:raise RuntimeError("No validated vegetation composite")
groups=[]
for c in sat["clusters"]:
    ids=[i for i,p in enumerate(points) if p.get("clusterId")==c["id"]];summary={}
    for r in results:
        vals=[r["values"][i] for i in ids if r["values"][i] is not None]
        summary[r["period"]]={"n":len(vals),"medianNDVI":round(statistics.median(vals),4) if vals else None}
    groups.append({"id":c["id"],"ndvi":summary})
out=ROOT/"farmgraph-vegetation-evidence";out.mkdir(exist_ok=True)
(out/"modis-terra-ndvi.json").write_text(json.dumps({"dataset":"MOD13Q1.061 Terra 16-day vegetation index","unit":"NDVI index","sourceDocs":"https://doi.org/10.5067/MODIS/MOD13Q1.061","method":"Nearest native raster pixel, reliability rank 0 only. Fixed composites, no interpolation. Cluster median over valid reference points, not area mean. Not crop species, yield or a farm measurement.","pointIds":[p["id"] for p in points],"periods":results,"failed":failed,"clusters":groups},separators=(",",":"))+"\n")
print(json.dumps({"periods":len(results),"failed":failed,"points":len(points)}))
