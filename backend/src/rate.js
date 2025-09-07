import { supabaseAdmin } from "./supabase.js";

const { UPLOADS_PER_DAY = 3 } = process.env;

export async function countToday(uid) {
  // const { data, error } = await supabaseAdmin.rpc("count_uploads_today", {
  //   p_uid: uid,
  // });
  // if (error) throw error;
  // return data || 0;
  return 0; // TODO: remove this line when enabling rate limits
}

export async function enforceDailyLimit(uid) {
  const used = await countToday(uid);
  if (used >= Number(UPLOADS_PER_DAY)) {
    const err = new Error("limit");
    err.code = "LIMIT";
    throw err;
  }
}

export async function insertUploadRecord({
  uid,
  originalPath,
  resultPath,
  params,
}) {
  const { error } = await supabaseAdmin.from("uploads").insert([
    {
      user_token: uid,
      original_path: originalPath,
      result_path: resultPath,
      params,
    },
  ]);
  if (error) throw error;
}
