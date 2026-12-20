import express from "express";
export function createSensoryRouter({pool,isDatabaseReady}) {
 const router=express.Router(),ready=()=>Boolean(pool&&isDatabaseReady());
 router.get("/catalog",async(_req,res)=>{
  if(!ready())return res.status(503).json({ok:false,error:"هستهٔ دادهٔ جهان هنوز آماده نیست."});
  try{
   const [domains,sites,counts]=await Promise.all([
    pool.query("SELECT domain_code,display_name,sense_family,description,measurement_method,limitations,status FROM world_sensory_domains WHERE is_public=TRUE ORDER BY sort_order,domain_code"),
    pool.query("SELECT slug,display_name,habitat_type,region_slug,description,domain_codes,virtual_environment,physical_status,data_status,source_note FROM world_sensory_sites WHERE is_public=TRUE ORDER BY sort_order,slug"),
    pool.query("SELECT COUNT(*) FILTER (WHERE synthetic_only=TRUE)::int AS synthetic_records,COUNT(*) FILTER (WHERE review_status='verified' AND synthetic_only=FALSE)::int AS verified_instrument_records,COUNT(*) FILTER (WHERE review_status='pending')::int AS pending_records FROM world_sensory_samples")
   ]);
   return res.set("Cache-Control","public, max-age=30").json({ok:true,protocol:{name:"Suraya Sensory Proof",version:"SSP-0.1",genomeSchema:"S-Genome-0.1",verification:"human-review-required",publicVerification:true,privateScoringCore:false},domains:domains.rows,sites:sites.rows,records:counts.rows[0],boundaries:{physicalSensorsConnected:false,syntheticDataIsNotMeasurement:true,financialValue:false,tokenIssuance:false,rawPersonalDataCollection:false}});
  }catch(error){console.error("Sensory catalog failed:",error.message);return res.status(503).json({ok:false,error:"دریافت دفتر پژوهش حسی ممکن نشد."});}
 });
 return router;
}
