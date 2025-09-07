import { supabaseAdmin } from "./supabase.js";

const { SUPABASE_BUCKET_ORIGINALS, SUPABASE_BUCKET_RESULTS } = process.env;

export async function cleanup(days = 7) {
  const { data, error } = await supabaseAdmin.rpc("list_old_uploads", {
    p_days: days,
  });
  if (error) throw error;

  const pathsOrig = [];
  const pathsRes = [];
  for (const row of data) {
    if (row.original_path) pathsOrig.push(row.original_path);
    if (row.result_path) pathsRes.push(row.result_path);
  }

  const delOrig = pathsOrig.length
    ? await supabaseAdmin.storage
        .from(SUPABASE_BUCKET_ORIGINALS)
        .remove(pathsOrig)
    : { data: null, error: null };
  const delRes = pathsRes.length
    ? await supabaseAdmin.storage.from(SUPABASE_BUCKET_RESULTS).remove(pathsRes)
    : { data: null, error: null };

  const { error: delRowsErr } = await supabaseAdmin
    .from("uploads")
    .delete()
    .lt("created_at", new Date(Date.now() - days * 86400_000).toISOString());

  return {
    removedOriginals: pathsOrig.length,
    removedResults: pathsRes.length,
    storageErrors: [delOrig.error, delRes.error].filter(Boolean),
    dbError: delRowsErr || null,
  };
}
