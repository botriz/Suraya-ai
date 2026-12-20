import express from "express";
const isUuid = (value) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const EVENTS = new Set(["page_view","feature_open","feature_use","preference_set"]);
const FEATURES = new Set(["play","character","wardrobe","emotes","missions","city","map","social","controls","profile","collection","settings"]);
const VALUES = new Set(["fantasy","water","fire","nature","light","dark","exploration","crafting","social","story","competitive","cooperative","mobile","camera_follow","camera_free","unknown"]);
const CATEGORIES = new Set(["idea","problem","character","mission","city","controls","other"]);

export function createGameInsightsRouter({ pool, isDatabaseReady }) {
  const router = express.Router();
  const ready = () => Boolean(pool && isDatabaseReady());
  const recent = new Map();
  function allow(visitorId, now=Date.now()) {
    const item=recent.get(visitorId)||{start:now,count:0};
    if(now-item.start>60000){item.start=now;item.count=0;}
    item.count++;recent.set(visitorId,item);
    if(recent.size>5000)for(const [key,value] of recent)if(now-value.start>120000)recent.delete(key);
    return item.count<=30;
  }
  router.post("/events", async (req,res) => {
    const visitorId=typeof req.body?.visitorId==="string"?req.body.visitorId:"";
    const eventType=typeof req.body?.eventType==="string"?req.body.eventType:"";
    const feature=typeof req.body?.feature==="string"?req.body.feature:"";
    const value=typeof req.body?.value==="string"?req.body.value:null;
    if(!isUuid(visitorId)||!EVENTS.has(eventType)||!FEATURES.has(feature)||(value&&!VALUES.has(value)))
      return res.status(400).json({ok:false,error:"دادهٔ رویداد معتبر نیست."});
    if(!ready())return res.status(503).json({ok:false,error:"ثبت بازخورد موقتاً در دسترس نیست."});
    if(!allow(visitorId))return res.status(429).json({ok:false,error:"تعداد رویدادها بیش از حد مجاز است."});
    try{
      await pool.query("INSERT INTO world_game_insight_events(visitor_id,event_type,feature_slug,value_slug) VALUES($1,$2,$3,$4)",[visitorId,eventType,feature,value]);
      return res.status(202).json({ok:true,accepted:true});
    }catch(error){console.error("Game insight event failed:",error.message);return res.status(503).json({ok:false,error:"ثبت رویداد انجام نشد."});}
  });
  router.post("/feedback", async (req,res) => {
    const visitorId=typeof req.body?.visitorId==="string"?req.body.visitorId:"";
    const category=typeof req.body?.category==="string"?req.body.category:"";
    const message=typeof req.body?.message==="string"?req.body.message.trim():"";
    const page=typeof req.body?.page==="string"?req.body.page:"play";
    if(!isUuid(visitorId)||!CATEGORIES.has(category)||message.length<8||message.length>1200||!FEATURES.has(page))
      return res.status(400).json({ok:false,error:"متن یا دسته‌بندی پیشنهاد معتبر نیست."});
    if(!ready())return res.status(503).json({ok:false,error:"ثبت پیشنهاد موقتاً در دسترس نیست."});
    if(!allow(visitorId))return res.status(429).json({ok:false,error:"برای ثبت درخواست جدید کمی صبر کنید."});
    try{
      const result=await pool.query("INSERT INTO world_game_feedback(visitor_id,category,message,page_slug) VALUES($1,$2,$3,$4) RETURNING feedback_id,created_at",[visitorId,category,message,page]);
      return res.status(201).json({ok:true,feedback:{id:result.rows[0].feedback_id,createdAt:result.rows[0].created_at,status:"new"}});
    }catch(error){console.error("Game feedback failed:",error.message);return res.status(503).json({ok:false,error:"ثبت پیشنهاد انجام نشد."});}
  });
  router.delete("/visitor/:visitorId", async (req,res) => {
    const visitorId=String(req.params.visitorId||"");
    if(!isUuid(visitorId))return res.status(400).json({ok:false,error:"شناسه معتبر نیست."});
    if(!ready())return res.status(503).json({ok:false,error:"حذف داده‌ها موقتاً در دسترس نیست."});
    const client=await pool.connect();
    try{
      await client.query("BEGIN");
      await client.query("DELETE FROM world_game_insight_events WHERE visitor_id=$1",[visitorId]);
      await client.query("DELETE FROM world_game_feedback WHERE visitor_id=$1",[visitorId]);
      await client.query("COMMIT");
      recent.delete(visitorId);
      return res.json({ok:true,deleted:true});
    }catch(error){await client.query("ROLLBACK");console.error("Game insight deletion failed:",error.message);return res.status(503).json({ok:false,error:"حذف داده‌ها انجام نشد."});}
    finally{client.release();}
  });
  return router;
}
