"""Sample public ESA WorldCover 2021 COG overviews at deterministic reference points.
Historical land-cover proxy, not crop type, ownership, field boundary or parcel evidence.
No district-level area redistribution. Fail closed if any tile cannot be read.
"""
import json, math, pathlib, subprocess, collections, os
import numpy as np
import rasterio
from rasterio.enums import Resampling
ROOT=pathlib.Path(__file__).resolve().parents[1]
js="const g=require('./dashboard/src/farmgraph-public-geometry.js'),d=require('./dashboard/src/farmgraph-public-data.js'),v=require('./dashboard/src/farmgraph-v3-core.js');console.log(JSON.stringify(v.grid(g.geo,d.D.districts,.1)))"
cells=json.loads(subprocess.check_output(["node","-e",js],cwd=ROOT))
def tile_for(lon,lat):
    return f"N{math.floor(lat/3)*3:02d}E{math.floor(lon/3)*3:03d}"
tiles=collections.defaultdict(list)
for c in cells:
    tiles[tile_for(c["lon"],c["lat"])].append(c)
records=[]
sources=[]
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",GDAL_HTTP_TIMEOUT="35",GDAL_HTTP_MAX_RETRY="2"):
    for tile, members in sorted(tiles.items()):
        url=f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif"
        with rasterio.open(url) as ds:
            assert ds.crs.to_epsg()==4326
            # Use 64x overview (categorical nearest-neighbor) to keep the download bounded.
            factor=max(ds.overviews(1))
            height,width=math.ceil(ds.height/factor),math.ceil(ds.width/factor)
            arr=ds.read(1,out_shape=(height,width),resampling=Resampling.nearest)
            transform=ds.transform*ds.transform.scale(ds.width/width,ds.height/height)
            sources.append({"tile":tile,"url":url,"overviewFactor":factor,"shape":[height,width],"resolutionDegrees":[abs(transform.a),abs(transform.e)]})
            for c in members:
                # Nine central sample locations, each +/-0.02 degree, tile-contained.
                vals=[]
                for dy in [-.02,0,.02]:
                    for dx in [-.02,0,.02]:
                        x,y=c["lon"]+dx,c["lat"]+dy
                        if tile_for(x,y)!=tile: continue
                        col,row=(~transform)*(x,y); row,col=int(math.floor(row)),int(math.floor(col))
                        if 0<=row<height and 0<=col<width:
                            v=int(arr[row,col])
                            if v in [10,20,30,40,50,60,70,80,90,95,100]: vals.append(v)
                if not vals: raise RuntimeError("No valid sample "+c["id"])
                records.append({"id":c["id"],"districtId":c["districtId"],"lon":c["lon"],"lat":c["lat"],"n":len(vals),"croplandSamples":vals.count(40),"classCounts":dict(collections.Counter(vals))})
        print(tile,len(members),flush=True)
assert len(records)==len(cells)
assert len(set(x["id"] for x in records))==len(records)
# Four-neighbour connected components of cropland-dominant sampled reference points.
# District boundaries are respected. Cells remain points, not delineated polygons.
key=lambda r:(r["districtId"],round(r["lon"]*10-.5),round(r["lat"]*10-.5))
eligible={key(r):r for r in records if r["croplandSamples"]/r["n"]>=.5}
clusters=[]
while eligible:
    k=min(eligible); stack=[k]; group=[]
    while stack:
        q=stack.pop()
        if q not in eligible:continue
        group.append(eligible.pop(q))
        d,x,y=q
        stack.extend([(d,x+1,y),(d,x-1,y),(d,x,y+1),(d,x,y-1)])
    group.sort(key=lambda r:r["id"])
    cid="WC21-"+group[0]["id"]
    for r in group:r["clusterId"]=cid
    clusters.append({"id":cid,"districtId":group[0]["districtId"],"points":len(group),"sampleCount":sum(r["n"] for r in group),"croplandSamples":sum(r["croplandSamples"] for r in group)})
result={"dataset":"ESA WorldCover 10m 2021 v200","license":"CC BY 4.0","citation":"https://doi.org/10.5281/zenodo.7254221","method":"Nearest categorical coarse COG overview; up to nine central samples per 0.1-degree reference point; samples may cross historical district borders. 50% cropland sample threshold and four-neighbour connectivity within historical district; no inferred field boundaries or area estimates.","sources":sources,"records":sorted(records,key=lambda r:r["id"]),"clusters":sorted(clusters,key=lambda r:r["id"])}
out=ROOT/"farmgraph-satellite-evidence";out.mkdir(exist_ok=True)
(out/"worldcover2021.json").write_text(json.dumps(result,separators=(",",":")))
print(json.dumps({"points":len(records),"croplandDominant":sum("clusterId" in r for r in records),"clusters":len(clusters),"tiles":len(sources)}))
