"""Explicit product-kg inventory optimization; not an agronomic prescription.
Three lexicographic LP stages: maximize minimum demand coverage, maximize total
delivered at that floor, then minimize transfer cost at that service level.
All operational input is supplied by the caller; no inferred stock or roads.
"""
import json, math, sys
import numpy as np
from scipy.optimize import linprog
from scipy.sparse import lil_matrix
def plan(request):
    if request.get("unit")!="kg_product" or request.get("kind")!="SCENARIO": raise ValueError("Explicit product kg and SCENARIO required")
    products=request["products"]; nodes=request["nodes"]; links=request["links"]; inventory=request["inventory"]
    if not 1<=len(nodes)<=100 or not 1<=len(products)<=20 or len(links)>600:raise ValueError("Scenario size limit")
    def ids(items):
        a=[x["id"] for x in items]
        if len(set(a))!=len(a) or any(not isinstance(x,str) or not x or len(x)>100 for x in a):raise ValueError("Invalid IDs")
        return a
    ns,ps,ls=ids(nodes),ids(products),ids(links)
    def number(x):
        if isinstance(x,bool) or not isinstance(x,(int,float)) or not math.isfinite(x) or not 0<=x<=1e10:raise ValueError("Invalid nonnegative quantity")
        return float(x)
    pairs=[(n,p) for n in ns for p in ps]; pairset=set(pairs); inv={}
    for row in inventory:
        k=(row["node"],row["product"])
        if k not in pairset or k in inv:raise ValueError("Unknown or duplicate inventory")
        stock,reserve,demand=(number(row[x]) for x in ("stockKg","reserveKg","demandKg"))
        if reserve>stock:raise ValueError("Reserve exceeds stock")
        inv[k]=(stock,reserve,demand)
    if set(inv)!=pairset:raise ValueError("Explicit inventory row required for every node/product (including zero)")
    routes={}
    for l in links:
        a,b=l["from"],l["to"]
        if a not in ns or b not in ns or a==b:raise ValueError("Invalid link")
        routes[l["id"]]=(a,b,number(l["capacityKg"]),number(l["costPerKg"]))
    # One shared capacity across all products on each directed link.
    flow={(l,p):i for i,(l,p) in enumerate((l,p) for l in ls for p in ps)}
    delivered={k:len(flow)+i for i,k in enumerate(pairs)}
    ending={k:len(flow)+len(pairs)+i for i,k in enumerate(pairs)}
    fair=len(flow)+2*len(pairs); nvar=fair+1
    eq=lil_matrix((len(pairs),nvar)); beq=[]
    for i,(n,p) in enumerate(pairs):
        for l,(a,b,_,_) in routes.items():
            if b==n:eq[i,flow[l,p]]=1
            if a==n:eq[i,flow[l,p]]=-1
        eq[i,delivered[n,p]]=-1;eq[i,ending[n,p]]=-1
        stock,reserve,demand=inv[n,p];beq.append(-(stock-reserve))
    requested=[k for k in pairs if inv[k][2]>0]
    ub=lil_matrix((len(ls)+len(requested),nvar));bub=[]
    for i,l in enumerate(ls):
        for p in ps:ub[i,flow[l,p]]=1
        bub.append(routes[l][2])
    for i,k in enumerate(requested,len(ls)):
        ub[i,fair]=inv[k][2];ub[i,delivered[k]]=-1;bub.append(0)
    bounds=[(0,None)]*nvar
    for k in pairs:bounds[delivered[k]]=(0,inv[k][2])
    bounds[fair]=(0,1)
    eq=eq.tocsr();ub=ub.tocsr()
    def solve(c,bounds,extra=None):
        from scipy.sparse import vstack
        aa,bb=ub,np.array(bub,dtype=float)
        if extra is not None:
            aa=vstack([aa,extra[0]]);bb=np.append(bb,extra[1])
        r=linprog(c,A_ub=aa,b_ub=bb,A_eq=eq,b_eq=beq,bounds=bounds,method="highs")
        if not r.success:raise RuntimeError("Optimization failed: "+r.message)
        return r.x
    c=np.zeros(nvar);c[fair]=-1;x1=solve(c,bounds);floor=max(0,x1[fair]-1e-8)
    bounds[fair]=(floor,1)
    c=np.zeros(nvar)
    for i in delivered.values():c[i]=-1
    x2=solve(c,bounds);total=sum(x2[i] for i in delivered.values())
    minimum=lil_matrix((1,nvar))
    for i in delivered.values():minimum[0,i]=-1
    c=np.zeros(nvar)
    for (l,p),i in flow.items():c[i]=routes[l][3]+1e-8
    x=solve(c,bounds,(minimum.tocsr(),-max(0,total-1e-6)))
    transfers=[{"link":l,"from":routes[l][0],"to":routes[l][1],"product":p,"kg":float(max(0,x[i]))} for (l,p),i in flow.items() if x[i]>1e-7]
    results=[]
    for k in pairs:
        stock,reserve,demand=inv[k];inbound=sum(f["kg"] for f in transfers if (f["to"],f["product"])==k);outbound=sum(f["kg"] for f in transfers if (f["from"],f["product"])==k)
        d=max(0,float(x[delivered[k]]));e=max(0,float(x[ending[k]]))
        if abs(stock-reserve+inbound-outbound-d-e)>1e-4 or d>demand+1e-4:raise RuntimeError("Node conservation failed")
        results.append({"node":k[0],"product":k[1],"stockKg":stock,"reserveKg":reserve,"demandKg":demand,"deliveredKg":d,"unmetKg":max(0,demand-d),"endingAvailableKg":e,"inboundKg":inbound,"outboundKg":outbound})
    for l in ls:
        if sum(f["kg"] for f in transfers if f["link"]==l)>routes[l][2]+1e-4:raise RuntimeError("Shared capacity failed")
    return {"kind":"PRODUCT_DISTRIBUTION_SCENARIO","unit":"kg_product","minimumCoverage":min((r["deliveredKg"]/r["demandKg"] for r in results if r["demandKg"]>0),default=1),"totalDeliveredKg":sum(r["deliveredKg"] for r in results),"totalUnmetKg":sum(r["unmetKg"] for r in results),"transferCost":sum(f["kg"]*routes[f["link"]][3] for f in transfers),"rows":results,"transfers":transfers,"dispatchAuthorized":False,"method":"Lexicographic max-min fulfillment, then max delivered, then min stated transfer cost. Caller-supplied stock, demand, reserve and shared link capacity. No product-to-nutrient conversion or agronomic advice."}
if __name__=="__main__":
    try: print(json.dumps(plan(json.load(sys.stdin)),allow_nan=False))
    except Exception as e:
        print(json.dumps({"error":str(e)}),file=sys.stderr);sys.exit(1)
