'use strict';
/* Reviewer-only research cohort. No automatic training, no point-to-parcel inference. */
const crypto=require('node:crypto'),hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
function cohort(db,{asOf,limit=500}={}){
 if(!day(asOf)||asOf>new Date().toISOString().slice(0,10)||!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Invalid cohort cutoff or limit');
 const labels=db.prepare(`SELECT l.*,p.geometry_hash,p.as_of AS revision_date,r.reviewed_at FROM crop_labels l JOIN crop_label_reviews r ON r.label_id=l.id JOIN ops_parcels p ON p.source=l.source AND p.parcel_id=l.parcel_id AND p.revision=l.parcel_revision WHERE l.status='ACCEPTED' AND r.decision='ACCEPTED' AND l.observed_on<=? AND substr(r.reviewed_at,1,10)<=? AND substr(l.received_at,1,10)<=? ORDER BY l.source,l.parcel_id,l.observed_on,l.id LIMIT ?`).all(asOf,asOf,asOf,limit+1);
 if(labels.length>limit)throw Error('Cohort exceeds limit; narrow cutoff or use reviewed offline export');
 const rejected={},records=[],count=k=>rejected[k]=(rejected[k]||0)+1;
 const specs={ndvi:{unit:'index',method:'REMOTE_SENSING_REPORTED',days:30},ph:{unit:'pH',method:'LAB_REPORTED',days:365},organic_carbon:{unit:'g/kg',method:'LAB_REPORTED',days:365},available_n:{unit:'mg/kg',method:'LAB_REPORTED',days:365},available_p:{unit:'mg/kg',method:'LAB_REPORTED',days:365},available_k:{unit:'mg/kg',method:'LAB_REPORTED',days:365}};
 const parcelBlocks=new Map();for(const l of labels){const key=hash([l.source,l.parcel_id]);const set=parcelBlocks.get(key)||new Set();set.add(l.block);parcelBlocks.set(key,set)}
 const used=new Set();for(const l of labels){const parcelKey=hash([l.source,l.parcel_id]);if(parcelBlocks.get(parcelKey).size!==1){count('PARCEL_SPANS_VALIDATION_BLOCKS');continue}
 const newer=db.prepare('SELECT 1 FROM ops_parcels WHERE source=? AND parcel_id=? AND revision>? AND as_of<=? LIMIT 1').get(l.source,l.parcel_id,l.parcel_revision,l.observed_on);if(newer){count('SUPERSEDED_AT_LABEL_DATE');continue}
 const obs=db.prepare(`SELECT o.*,i.received_at FROM ops_observations o JOIN ops_imports i ON i.id=o.import_id WHERE o.source=? AND o.parcel_id=? AND o.parcel_revision=? AND o.observed_on<=? AND substr(i.received_at,1,10)<=? ORDER BY o.observed_on DESC,o.observation_id`).all(l.source,l.parcel_id,l.parcel_revision,l.observed_on,asOf);
 const features={};for(const [k,s] of Object.entries(specs)){const o=obs.find(r=>r.metric===k&&r.unit===s.unit&&r.method===s.method&&(Date.parse(l.observed_on)-Date.parse(r.observed_on))/86400000<=s.days);features[k]=o?{value:o.value,unit:o.unit,observedOn:o.observed_on,ageDays:(Date.parse(l.observed_on)-Date.parse(o.observed_on))/86400000,observationHash:hash([o.source,o.observation_id,o.import_id,o.value,o.unit,o.observed_on])}:null}
 if(!features.ndvi){count('NO_MATCHED_PRIOR_NDVI');continue}const key=parcelKey+'|'+features.ndvi.observationHash;if(used.has(key)){count('DUPLICATE_SPECTRAL_OBSERVATION');continue}used.add(key);
 records.push({labelId:l.id,parcelKey,revision:l.parcel_revision,geometryHash:l.geometry_hash,block:l.block,observedOn:l.observed_on,crop:l.crop,labelEvidenceHash:l.evidence_hash,features});
 }
 const body={scope:'PRIVATE_REVIEWED_RESEARCH_COHORT_NOT_MODEL_RELEASE',asOf,reviewed:labels.length,eligible:records.length,rejected,blocks:new Set(records.map(r=>r.block)).size,classes:new Set(records.map(r=>r.crop)).size,records,operational:false,limitations:'Reported parcel observations and reviewed labels only. Hashes are identifiers, not anonymization. No reference-point-to-parcel inference. Features predate or coincide with label date; no independent temporal validation or production training authorization.'};return {...body,cohortHash:hash(body)};
}
module.exports={cohort};
