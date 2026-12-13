"""Fallback probe of the documented UC Davis geodata SoilGrids 30-arcsec mirror.
Read only the Rajasthan raster window via HTTP range requests. Retain source metadata,
apply the raster scale and offset, and refuse ambiguous or implausible pH units.
Do not merge into the 5km acquisition or fabricate missing values.
"""
import json,pathlib,math,os
import rasterio
from rasterio.windows import from_bounds
from rasterio.warp import transform
ROOT=pathlib.Path(__file__).resolve().parents[1]
points=json.loads((ROOT/"dashboard/src/farmgraph-worldcover2021.json").read_text())["records"]
url="https://geodata.ucdavis.edu/geodata/soil/soilgrids/phh2o_0-5cm_mean_30s.tif"
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",GDAL_HTTP_TIMEOUT="25",GDAL_HTTP_MAX_RETRY="1",GDAL_HTTP_CONNECTTIMEOUT="15",VSI_CACHE="FALSE"):
    with rasterio.open(url) as ds:
        assert ds.crs.to_epsg()==4326
        xs,ys=transform("EPSG:4326",ds.crs,[r["lon"] for r in points],[r["lat"] for r in points])
        w=from_bounds(min(xs)-.02,min(ys)-.02,max(xs)+.02,max(ys)+.02,ds.transform).round_offsets().round_lengths()
        assert w.width*w.height<2_000_000
        a=ds.read(1,window=w,masked=True)
        aff=ds.window_transform(w)
        scale,offset=ds.scales[0],ds.offsets[0]
        records=[]
        for p,x,y in zip(points,xs,ys):
            c,r=(~aff)*(x,y);r,c=math.floor(r),math.floor(c)
            v=a[r,c]
            raw=None if bool(a.mask[r,c]) else float(v)
            value=None if raw is None else raw*scale+offset
            records.append({"id":p["id"],"phh2o":value})
        vals=[r["phh2o"] for r in records if r["phh2o"] is not None]
        assert len(vals)>=.7*len(points) and all(0<x<=14 for x in vals), "No validated conventional pH units; no publication"
        result={"dataset":"UC Davis geodata reprojected SoilGrids mean surface pH","source":url,"license":"CC BY 4.0","sourceDocs":"https://rspatial.github.io/geodata/reference/soil_grids.html","depth":"0-5cm","resolutionDegrees":list(ds.res),"scale":scale,"offset":offset,"dtype":ds.dtypes[0],"metadata":ds.tags(1),"method":"Nearest pixel of 30-arcsecond aggregation; model estimate, not laboratory sample. Missing cells retained.","records":records}
        out=ROOT/"farmgraph-soil-mirror-evidence";out.mkdir(exist_ok=True)
        (out/"phh2o30s.json").write_text(json.dumps(result,separators=(",",":"))+"\n")
        print(json.dumps({"valid":len(vals),"min":min(vals),"max":max(vals),"scale":scale,"offset":offset,"resolution":list(ds.res)}))
