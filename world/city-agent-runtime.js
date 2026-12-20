// Bounded virtual-city workforce simulation. It never controls real equipment or external services.
export async function tickCitySimulation(pool) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const control = await client.query(
      "SELECT enabled,max_dispatch_per_tick FROM world_city_simulation_control WHERE control_id=1 FOR UPDATE"
    );
    if (!control.rowCount || control.rows[0].enabled !== true) {
      await client.query("COMMIT");
      return { enabled: false, dispatched: 0, advanced: 0, completed: 0 };
    }
    const limit = Number(control.rows[0].max_dispatch_per_tick) || 4;
    const activeLimit = Math.min(120, Math.max(limit * 12, 48));
    const queued = await client.query(
      "SELECT work_order_id,slug,required_role FROM world_city_work_orders WHERE status='queued' ORDER BY priority DESC,created_at,work_order_id LIMIT $1 FOR UPDATE SKIP LOCKED",
      [limit]
    );
    let dispatched = 0;
    for (const order of queued.rows) {
      const resident = await client.query(
        `SELECT resident.resident_id FROM world_city_residents resident
         WHERE resident.resident_role=$1 AND resident.status='active'
           AND NOT EXISTS (SELECT 1 FROM world_city_work_orders active
             WHERE active.assigned_resident_id=resident.resident_id AND active.status='running')
         ORDER BY resident.resident_id LIMIT 1 FOR UPDATE SKIP LOCKED`,
        [order.required_role]
      );
      if (!resident.rowCount) continue;
      const assigned = await client.query(
        "UPDATE world_city_work_orders SET status='running',assigned_resident_id=$2,updated_at=NOW() WHERE work_order_id=$1 AND status='queued' RETURNING work_order_id",
        [order.work_order_id,resident.rows[0].resident_id]
      );
      if (assigned.rowCount) {
        dispatched++;
        await client.query(
          "INSERT INTO world_city_agent_events(resident_id,work_order_id,event_type,payload) VALUES($1,$2,'work-order.assigned',$3::jsonb)",
          [resident.rows[0].resident_id,order.work_order_id,JSON.stringify({workOrder:order.slug,control:"central-simulation",externalAction:false})]
        );
      }
    }
    const active = await client.query(
      "SELECT work_order_id,assigned_resident_id,slug,progress FROM world_city_work_orders WHERE status='running' ORDER BY priority DESC,work_order_id LIMIT $1 FOR UPDATE SKIP LOCKED",
      [activeLimit]
    );
    let completed = 0;
    for (const order of active.rows) {
      const progress = Math.min(100,Number(order.progress)+10);
      const done = progress >= 100;
      await client.query(
        "UPDATE world_city_work_orders SET progress=$2,status=$3::varchar,completed_at=CASE WHEN $3::varchar='completed' THEN NOW() ELSE completed_at END,updated_at=NOW() WHERE work_order_id=$1",
        [order.work_order_id,progress,done?"completed":"running"]
      );
      if (done) {
        completed++;
        await client.query(
          "INSERT INTO world_city_agent_events(resident_id,work_order_id,event_type,payload) VALUES($1,$2,'work-order.completed',$3::jsonb)",
          [order.assigned_resident_id,order.work_order_id,JSON.stringify({workOrder:order.slug,progress:100,simulationOnly:true})]
        );
      }
    }
    await client.query("UPDATE world_city_simulation_control SET last_tick_at=NOW(),updated_at=NOW() WHERE control_id=1");
    await client.query("COMMIT");
    return { enabled: true, dispatched, advanced: active.rowCount, completed };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function startCitySimulationScheduler({ pool, isReady, logger = console }) {
  let running = false;
  const tick = async () => {
    if (running || !isReady()) return;
    running = true;
    try {
      const result = await tickCitySimulation(pool);
      if (result.enabled && (result.dispatched || result.completed)) {
        logger.info("Suraya virtual city simulation tick", result);
      }
    } catch (error) {
      logger.error("Suraya virtual city simulation tick failed:", error.message);
    } finally {
      running = false;
    }
  };
  void tick();
  const timer = setInterval(tick, 60_000);
  timer.unref?.();
  return () => clearInterval(timer);
}
