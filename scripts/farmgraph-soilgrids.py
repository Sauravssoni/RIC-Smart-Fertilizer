"""ISRIC 5-km aggregated SoilGrids mean predictions; surface 0-5 cm.
No lab measurements, available nitrogen or P/K inference. Nulls retained.
"""
import pathlib,json,subprocess,hashlib,urllib.request,os,statistics
import rasterio
from rasterio.warp import transform
ROOT=pathlib.Path(__file__).resolve().parents[1]
sat=json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text())
records=[{"id":r["id"],"districtId":r["districtId"],"clusterId":r.get("clusterId"),"lon":r["lon"],"lat":r["lat"],"soil":{}} for r in sat["records"]]
specs={"phh2o":(10,"pH",0,14),"soc":(10,"g/kg",0,600),"clay":(10,"%",0,100),"sand":(10,"%",0,100),"nitrogen":(100,"g/kg",0,50)}
sources={}
out=ROOT/"farmgraph-soil-evidence";out.mkdir(exist_ok=True)
for key,(factor,unit,lo,hi) in specs.items():
    url=f"https://files.isric.org/soilgrids/latest/data_aggregated/5000m/{key}/{key}_0-5cm_mean_5000.tif"
    path=out/(key+".tif")
    with urllib.request.urlopen(url,timeout=90) as response:
        data=response.read(30_000_001)
    if len(data)>30_000_000:raise RuntimeError("Download too large")
    path.write_bytes(data)
    with rasterio.open(path) as ds:
        xs,ys=transform("EPSG:4326",ds.crs,[r["lon"] for r in records],[r["lat"] for r in records])
        vals=list(ds.sample(zip(xs,ys),masked=True))
        count=0
        for r,v in zip(records,vals):
            x=None if bool(v.mask[0]) else float(v[0])/factor
            if x is not None and not lo<=x<=hi:x=None
            r["soil"][key]=x
            count+=x is not None
        sources[key]={"url":url,"sha256":hashlib.sha256(data).hexdigest(),"unit":unit,"factor":factor,"valid":count,"resolution":list(ds.res),"crs":str(ds.crs),"depth":"0-5cm","statistic":"mean"}
        print(key,count,flush=True)
    path.unlink()
    if count < len(records)*.7:raise RuntimeError("Insufficient coverage "+key)
clusters=[]
for c in sat["clusters"]:
    rs=[r for r in records if r["clusterId"]==c["id"]]
    fields={}
    for k in specs:
        vs=[r["soil"][k] for r in rs if r["soil"][k] is not None]
        fields[k]={"median":round(statistics.median(vs),3) if vs else None,"n":len(vs),"min":min(vs) if vs else None,"max":max(vs) if vs else None}
    clusters.append({"id":c["id"],"districtId":c["districtId"],"points":len(rs),"soil":fields})
result={"dataset":"ISRIC SoilGrids 5km aggregated predictions","depth":"0-5cm","license":"CC BY 4.0","sourceDocs":"https://docs.isric.org/globaldata/soilgrids/SoilGrids_faqs_01.html","method":"Nearest raster cell at each historical reference point; mean model predictions from 5km aggregation. Cluster median is unweighted across valid reference points; min-max is spatial spread, not uncertainty interval. Not lab chemistry or fertilizer advice.","sources":sources,"records":records,"clusters":clusters}
(out/"soilgrids5000.json").write_text(json.dumps(result,separators=(",",":"))+"\n")
print(json.dumps({"points":len(records),"clusters":len(clusters),"valid":{k:v["valid"] for k,v in sources.items()}}))
