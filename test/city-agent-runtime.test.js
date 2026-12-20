import test from "node:test";
import assert from "node:assert/strict";
import { tickCitySimulation } from "../world/city-agent-runtime.js";

test("central city simulation dispatches and completes only virtual work orders", async () => {
  const calls=[];
  let released=false;
  const client={
    async query(sql,params=[]){
      calls.push({sql,params});
      if(sql.includes("SELECT enabled,max_dispatch_per_tick")) return {rowCount:1,rows:[{enabled:true,max_dispatch_per_tick:4}]};
      if(sql.includes("SELECT work_order_id,slug,required_role")) return {rowCount:1,rows:[{work_order_id:7,slug:"factory-quality-check",required_role:"quality-engineer"}]};
      if(sql.includes("SELECT resident.resident_id")) return {rowCount:1,rows:[{resident_id:3}]};
      if(sql.includes("UPDATE world_city_work_orders SET status='running'")) return {rowCount:1,rows:[{work_order_id:7}]};
      if(sql.includes("SELECT work_order_id,assigned_resident_id,slug,progress")) return {rowCount:1,rows:[{work_order_id:7,assigned_resident_id:3,slug:"factory-quality-check",progress:90}]};
      if(sql.includes("UPDATE world_city_work_orders SET progress=")) {
        assert.match(sql,/status=\$3::varchar/);
        assert.match(sql,/\$3::varchar='completed'/);
        assert.equal(params[2],"completed");
        return {rowCount:1,rows:[]};
      }
      return {rowCount:1,rows:[]};
    },
    release(){released=true;}
  };
  const result=await tickCitySimulation({connect:async()=>client});
  assert.deepEqual(result,{enabled:true,dispatched:1,advanced:1,completed:1});
  assert.equal(released,true);
  const activeQuery=calls.find(call=>call.sql.includes("SELECT work_order_id,assigned_resident_id,slug,progress"));
  assert.equal(activeQuery.params[0],48);
  assert.equal(calls.some(call=>call.sql.includes("world_city_agent_events")),true);
  assert.equal(calls.some(call=>/external|real equipment|spend/i.test(call.sql)),false);
});

test("central city simulation does not dispatch work while disabled", async () => {
  const calls=[];
  let released=false;
  const client={
    async query(sql){calls.push(sql);if(sql.includes("SELECT enabled,max_dispatch_per_tick"))return {rowCount:1,rows:[{enabled:false,max_dispatch_per_tick:4}]};return {rowCount:1,rows:[]};},
    release(){released=true;}
  };
  const result=await tickCitySimulation({connect:async()=>client});
  assert.deepEqual(result,{enabled:false,dispatched:0,advanced:0,completed:0});
  assert.equal(released,true);
  assert.equal(calls.some(sql=>sql.includes("FROM world_city_work_orders")),false);
});
