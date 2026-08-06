import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const MAX_BATCH_SIZE = 25;

type CleanupItem = {
  outbox_id: string;
  bucket_id: string;
  object_name: string;
  lease_token: string;
  attempt: number;
};

type CleanupResult = {
  outbox_id: string;
  status: "deleted" | "retry_scheduled" | "lease_pending";
  error_code?: "STORAGE_DELETE_FAILED" | "ACK_FAILED";
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function processItem(
  client: SupabaseClient,
  item: CleanupItem,
): Promise<CleanupResult> {
  const { error: deleteError } = await client.storage
    .from(item.bucket_id)
    .remove([item.object_name]);

  if (deleteError) {
    const { error: failError } = await client.rpc("fail_storage_cleanup", {
      p_outbox_id: item.outbox_id,
      p_lease_token: item.lease_token,
      p_error_code: "STORAGE_DELETE_FAILED",
    });
    return failError
      ? {
        outbox_id: item.outbox_id,
        status: "lease_pending",
        error_code: "STORAGE_DELETE_FAILED",
      }
      : {
        outbox_id: item.outbox_id,
        status: "retry_scheduled",
        error_code: "STORAGE_DELETE_FAILED",
      };
  }

  const { error: ackError } = await client.rpc("ack_storage_cleanup", {
    p_outbox_id: item.outbox_id,
    p_lease_token: item.lease_token,
  });
  if (ackError) {
    return {
      outbox_id: item.outbox_id,
      status: "lease_pending",
      error_code: "ACK_FAILED",
    };
  }

  return { outbox_id: item.outbox_id, status: "deleted" };
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return json({ ok: false, error: "POST_REQUIRED" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ ok: false, error: "SERVER_CONFIGURATION_MISSING" }, 500);
  }
  if (request.headers.get("authorization") !== `Bearer ${serviceRoleKey}`) {
    return json({ ok: false, error: "SERVICE_ROLE_REQUIRED" }, 401);
  }

  let body: Record<string, unknown> = {};
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    // An empty body uses the smallest batch.
  }
  const requestedBatch = typeof body.batch_size === "number"
    ? Math.floor(body.batch_size)
    : 1;
  const batchSize = Math.min(MAX_BATCH_SIZE, Math.max(1, requestedBatch));
  const workerId = crypto.randomUUID();
  const client: SupabaseClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.rpc("claim_storage_cleanup_batch", {
    p_worker_id: workerId,
    p_batch_size: batchSize,
  });
  if (error) {
    return json({ ok: false, error: "CLAIM_FAILED" }, 503);
  }

  const items = (data ?? []) as CleanupItem[];
  const results = await Promise.all(
    items.map((item) => processItem(client, item)),
  );
  return json({
    ok: true,
    claimed: items.length,
    deleted: results.filter((result) => result.status === "deleted").length,
    retry_scheduled: results.filter(
      (result) => result.status === "retry_scheduled",
    ).length,
    lease_pending: results.filter(
      (result) => result.status === "lease_pending",
    ).length,
    results,
  });
});
